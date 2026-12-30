import asyncio
import io
import os
import re
import urllib.parse
from collections import OrderedDict
from typing import Optional, Tuple

import httpx
import mutagen
from fastapi import APIRouter, Depends, Query, Response
from PIL import Image

from ..adapters.feishin.client import feishin_client
from ..config import settings
from ..security import require_auth

router = APIRouter(prefix="/api/artwork", tags=["artwork"])

DEFAULT_COVER_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#181a20"/>
      <stop offset="100%" stop-color="#0c0d10"/>
    </linearGradient>
  </defs>
  <rect width="300" height="300" fill="url(#bg)"/>
  <circle cx="150" cy="150" r="78" fill="none" stroke="#2a2e39" stroke-width="6"/>
  <path d="M100 185 L150 120 L200 185" fill="none" stroke="#f59e0b" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="150" cy="155" r="10" fill="#f59e0b"/>
</svg>"""

ALLOWED_LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}
MAX_ARTWORK_BYTES = 15 * 1024 * 1024
MAX_ARTWORK_CACHE_BYTES = 64 * 1024 * 1024
_art_cache: "OrderedDict[str, Tuple[bytes, str]]" = OrderedDict()
_art_cache_bytes: int = 0
_http_client: Optional[httpx.AsyncClient] = None


def _get_http_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(
            timeout=5.0,
            follow_redirects=False,
            limits=httpx.Limits(max_connections=16, max_keepalive_connections=8),
        )
    return _http_client


async def close_http_client() -> None:
    global _http_client
    if _http_client is not None and not _http_client.is_closed:
        await _http_client.aclose()
    _http_client = None


def _cache_put(key: str, data: bytes, media_type: str) -> None:
    global _art_cache_bytes
    if len(data) > MAX_ARTWORK_BYTES:
        return
    prev = _art_cache.pop(key, None)
    if prev is not None:
        _art_cache_bytes -= len(prev[0])
    _art_cache[key] = (data, media_type)
    _art_cache_bytes += len(data)
    _art_cache.move_to_end(key)
    while len(_art_cache) > 250 or _art_cache_bytes > MAX_ARTWORK_CACHE_BYTES:
        _, (evicted, _) = _art_cache.popitem(last=False)
        _art_cache_bytes -= len(evicted)


def _resize_thumb(raw: bytes, size: int = 180) -> Tuple[bytes, str]:
    try:
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        im.thumbnail((size, size), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=85)
        return buf.getvalue(), "image/jpeg"
    except Exception:
        return raw, "image/jpeg"


def _strip_size_params(url: str) -> str:
    return re.sub(r"&(size|width|height)=\d+", "", url)


async def _fetch_internal_url(url: str, thumb: bool = False) -> Optional[Tuple[bytes, str]]:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https") or (parsed.hostname or "").lower() not in ALLOWED_LOCAL_HOSTS:
        return None
    target = url if thumb else _strip_size_params(url)
    try:
        client = _get_http_client()
        async with client.stream("GET", target) as resp:
            if resp.status_code != 200:
                return None
            cl_raw = resp.headers.get("content-length")
            if cl_raw and cl_raw.isdigit() and int(cl_raw) > MAX_ARTWORK_BYTES:
                return None
            chunks = []
            total = 0
            async for chunk in resp.aiter_bytes():
                total += len(chunk)
                if total > MAX_ARTWORK_BYTES:
                    return None
                chunks.append(chunk)
            content = b"".join(chunks)
            if content:
                ct = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
                if not ct.startswith("image/"):
                    ct = "image/jpeg"
                if thumb:
                    return await asyncio.to_thread(_resize_thumb, content, 180)
                return content, ct
    except Exception:
        return None
    return None


def _extract_embedded_art(file_path: str, thumb: bool = False) -> Optional[Tuple[bytes, str]]:
    music_real = os.path.realpath(settings.MUSIC_DIR)
    cand_real = os.path.realpath(file_path)
    if not cand_real.startswith(music_real + os.sep) or not os.path.isfile(cand_real):
        return None
    try:
        m = mutagen.File(cand_real)
        raw = None
        mime = "image/jpeg"
        if hasattr(m, "pictures") and m.pictures:
            raw = m.pictures[0].data
            mime = m.pictures[0].mime or "image/jpeg"
        elif m is not None and getattr(m, "tags", None):
            for k, v in m.tags.items():
                if k.startswith("APIC"):
                    raw = v.data
                    mime = v.mime or "image/jpeg"
                    break
        if raw:
            return _resize_thumb(raw, 180) if thumb else (raw, mime)
    except Exception:
        return None
    return None


@router.get("/current")
async def get_current_art(thumb: bool = Query(False), auth: bool = Depends(require_auth)):
    track = feishin_client.status.current_track
    track_id = (track.id if track else "") or "none"
    cache_key = f"cur:{track_id}:{int(thumb)}"
    if cache_key in _art_cache:
        data, ct = _art_cache[cache_key]
        return Response(content=data, media_type=ct, headers={"Cache-Control": "private, max-age=300"})

    # 1. Localhost Navidrome URL (never exposed to browser)
    internal_url = feishin_client.get_current_internal_art_url()
    if internal_url:
        res = await _fetch_internal_url(internal_url, thumb=thumb)
        if res:
            _cache_put(cache_key, res[0], res[1])
            return Response(content=res[0], media_type=res[1], headers={"Cache-Control": "private, max-age=300"})

    # 2. Feishin WebSocket proxy fallback (works even for Jellyfin/external URLs)
    proxied = await feishin_client.fetch_current_artwork_via_proxy(timeout=4.0)
    if proxied:
        out = await asyncio.to_thread(_resize_thumb, proxied, 180) if thumb else (proxied, "image/jpeg")
        _cache_put(cache_key, out[0], out[1])
        return Response(content=out[0], media_type=out[1], headers={"Cache-Control": "private, max-age=300"})

    # 3. Embedded local file fallback
    if track and track.filename:
        res = await asyncio.to_thread(_extract_embedded_art, track.filename, thumb)
        if res:
            _cache_put(cache_key, res[0], res[1])
            return Response(content=res[0], media_type=res[1], headers={"Cache-Control": "private, max-age=300"})

    return Response(content=DEFAULT_COVER_SVG, media_type="image/svg+xml", headers={"Cache-Control": "no-cache"})


@router.get("/item/{item_id}")
async def get_item_art(item_id: str, thumb: bool = Query(True), auth: bool = Depends(require_auth)):
    cache_key = f"item:{item_id}:{int(thumb)}"
    if cache_key in _art_cache:
        data, ct = _art_cache[cache_key]
        return Response(content=data, media_type=ct, headers={"Cache-Control": "private, max-age=3600"})

    internal_url = feishin_client.get_internal_art_url(item_id)
    if internal_url:
        res = await _fetch_internal_url(internal_url, thumb=thumb)
        if res:
            _cache_put(cache_key, res[0], res[1])
            return Response(content=res[0], media_type=res[1], headers={"Cache-Control": "private, max-age=3600"})

    return Response(content=DEFAULT_COVER_SVG, media_type="image/svg+xml", headers={"Cache-Control": "private, max-age=60"})


@router.get("/file")
async def get_file_art(path: str = Query(...), thumb: bool = Query(False), auth: bool = Depends(require_auth)):
    decoded_path = urllib.parse.unquote(path)
    if decoded_path.startswith("file://"):
        decoded_path = decoded_path[7:]
    res = await asyncio.to_thread(_extract_embedded_art, decoded_path, thumb)
    if res:
        return Response(content=res[0], media_type=res[1], headers={"Cache-Control": "private, max-age=3600"})
    return Response(content=DEFAULT_COVER_SVG, media_type="image/svg+xml")
