import asyncio
import base64
import json
import logging
import urllib.parse
import uuid
from collections import OrderedDict
from typing import Any, Callable, Dict, List, Optional

import websockets
from websockets.exceptions import ConnectionClosed

from ...config import settings
from ...models.player import PlayerStatus, TrackMetadata
from ...models.playlist import AlbumCard, PlaylistInfo, QueueItem, QueueState, RadioStation

logger = logging.getLogger("feishin_client")

VALID_PLAY_TYPES = {"now", "next", "last", "shuffle", "nextShuffle", "lastShuffle", "index"}


def format_duration(seconds: float) -> str:
    secs = max(0, int(round(seconds)))
    h = secs // 3600
    m = (secs % 3600) // 60
    s = secs % 60
    if h > 0:
        return f"{h}:{m:02d}:{s:02d}"
    return f"{m}:{s:02d}"


def _ms_to_sec(val: Any) -> int:
    if val is None:
        return 0
    try:
        num = float(val)
    except (TypeError, ValueError):
        return 0
    # Feishin 1.17 sends song/album/playlist durations in milliseconds
    return max(0, int(round(num / 1000.0)))


def _repeat_to_int(repeat: str) -> int:
    if repeat == "one":
        return 1
    if repeat == "all":
        return 3
    return 0


def _map_playback_state(raw: str) -> str:
    r = (raw or "").lower()
    if r == "playing":
        return "Playing"
    if r == "paused":
        return "Paused"
    if r == "stopped":
        return "Stopped"
    return "Idle"


class FeishinClient:
    """Async WebSocket Remote Control client for Feishin 1.17+ (port 4333)."""

    def __init__(self) -> None:
        self.status = PlayerStatus(
            feishin_connected=False,
            feishin_version=settings.FEISHIN_VERSION,
        )
        self.queue_state = QueueState()
        self.radio_status: Dict[str, Any] = {"isActive": False}
        self._ws: Any = None
        self._running = False
        self._task: Optional[asyncio.Task] = None
        self._listeners: List[Callable[[str, Any], None]] = []
        self._pending: Dict[str, asyncio.Future] = {}
        self._art_urls: "OrderedDict[str, str]" = OrderedDict()
        self._proxy_future: Optional[asyncio.Future] = None
        self._proxy_lock = asyncio.Lock()
        self._current_song_image_url: Optional[str] = None
        self._last_emitted_pos: int = -1
        self._send_lock = asyncio.Lock()

        # Simple browse caches for counts shown in /api/system/info
        self.playlists_count: int = 0
        self.albums_count: int = 0
        self.tracks_count: int = 0

    def add_listener(self, callback: Callable[[str, Any], None]) -> None:
        if callback not in self._listeners:
            self._listeners.append(callback)

    def _emit(self, event_type: str, data: Any) -> None:
        for cb in list(self._listeners):
            try:
                cb(event_type, data)
            except Exception as e:
                logger.debug("Listener error on %s: %s", event_type, e)

    def _register_art_url(self, item_id: Optional[str], image_url: Optional[str]) -> Optional[str]:
        if not item_id or not image_url or not isinstance(image_url, str):
            return None
        # Store Navidrome URL strictly server-side so auth tokens never leak to browser
        self._art_urls[item_id] = image_url
        self._art_urls.move_to_end(item_id)
        while len(self._art_urls) > 4000:
            self._art_urls.popitem(last=False)
        return f"/api/artwork/item/{urllib.parse.quote(item_id, safe='')}"

    def get_internal_art_url(self, item_id: str) -> Optional[str]:
        return self._art_urls.get(item_id)

    def get_current_internal_art_url(self) -> Optional[str]:
        return self._current_song_image_url

    def _normalize_song(self, raw: Optional[Dict[str, Any]], index: int = 0) -> Optional[TrackMetadata]:
        if not raw or not isinstance(raw, dict):
            return None
        song_id = str(raw.get("id") or "")
        length_sec = _ms_to_sec(raw.get("duration"))
        container = (raw.get("container") or "").upper() or None
        bit_depth = raw.get("bitDepth")
        sample_rate = raw.get("sampleRate")
        bit_rate = raw.get("bitRate")
        is_hi_res = bool(
            (bit_depth and int(bit_depth) > 16)
            or (sample_rate and int(sample_rate) > 48000)
        )
        genres = raw.get("genres") or []
        genre_str = ""
        if isinstance(genres, list) and genres:
            first_g = genres[0]
            genre_str = first_g.get("name", "") if isinstance(first_g, dict) else str(first_g)

        image_url = raw.get("imageUrl")
        self._current_song_image_url = image_url if isinstance(image_url, str) and image_url else None
        has_art = bool(self._current_song_image_url or raw.get("path"))
        if song_id and self._current_song_image_url:
            self._register_art_url(song_id, self._current_song_image_url)

        # Map container path /music/... to host path /home/mert/Müzik/... for local artwork fallback
        raw_path = raw.get("path") or ""
        host_path = raw_path
        if isinstance(raw_path, str) and raw_path.startswith("/music/"):
            host_path = settings.MUSIC_DIR.rstrip("/") + raw_path[len("/music"):]

        return TrackMetadata(
            id=song_id or None,
            unique_id=raw.get("_uniqueId") or raw.get("uniqueId"),
            index=index,
            title=raw.get("name") or "",
            artist=raw.get("artistName") or "",
            album=raw.get("album") or "",
            albumartist=raw.get("albumArtistName") or "",
            track=raw.get("trackNumber") or 0,
            disc=raw.get("discNumber") or 0,
            length=length_sec,
            pretty_length=format_duration(length_sec),
            year=str(raw.get("year") or raw.get("releaseYear") or ""),
            genre=genre_str,
            is_local=True,
            filename=host_path,
            url=f"file://{host_path}" if host_path else "",
            has_art=has_art,
            art_url=f"/api/artwork/current?id={urllib.parse.quote(song_id, safe='')}" if has_art and song_id else ("/api/artwork/current" if has_art else None),
            audio_format=container,
            bit_depth=int(bit_depth) if bit_depth is not None else None,
            sample_rate=int(sample_rate) if sample_rate is not None else None,
            bit_rate=int(bit_rate) if bit_rate is not None else None,
            is_hi_res=is_hi_res,
            user_favorite=bool(raw.get("userFavorite")),
            user_rating=raw.get("userRating"),
            play_count=raw.get("playCount"),
            server_type=raw.get("_serverType"),
            album_id=raw.get("albumId"),
            context_playlist_id=raw.get("_contextPlaylistId"),
        )

    def _normalize_queue(self, data: Dict[str, Any]) -> QueueState:
        current_uid = data.get("currentUniqueId")
        raw_items = data.get("items") or []
        items: List[QueueItem] = []
        for idx, it in enumerate(raw_items):
            if not isinstance(it, dict):
                continue
            item_id = str(it.get("id") or "")
            uid = str(it.get("uniqueId") or it.get("_uniqueId") or f"{item_id}-{idx}")
            length_sec = _ms_to_sec(it.get("duration"))
            art_url = self._register_art_url(item_id, it.get("imageUrl"))
            items.append(
                QueueItem(
                    id=item_id,
                    unique_id=uid,
                    index=idx,
                    title=it.get("name") or "",
                    artist=it.get("artistName") or "",
                    album=it.get("album") or "",
                    length=length_sec,
                    pretty_length=format_duration(length_sec),
                    has_art=bool(art_url),
                    art_url=art_url,
                    is_current=(uid == current_uid) if current_uid else False,
                )
            )
        return QueueState(current_unique_id=current_uid, items=items)

    def _normalize_playlist_item(self, it: Dict[str, Any]) -> PlaylistInfo:
        pid = str(it.get("id") or "")
        dur = _ms_to_sec(it.get("duration"))
        art_url = self._register_art_url(pid, it.get("imageUrl"))
        return PlaylistInfo(
            id=pid,
            name=it.get("name") or "",
            song_count=int(it.get("songCount") or 0),
            duration=dur,
            pretty_duration=format_duration(dur),
            has_art=bool(art_url),
            art_url=art_url,
        )

    def _normalize_album_item(self, it: Dict[str, Any]) -> AlbumCard:
        aid = str(it.get("id") or "")
        dur = _ms_to_sec(it.get("duration"))
        art_url = self._register_art_url(aid, it.get("imageUrl"))
        yr = it.get("releaseYear") or it.get("year")
        return AlbumCard(
            id=aid,
            name=it.get("name") or "",
            artist=it.get("albumArtistName") or it.get("artistName") or "",
            song_count=int(it.get("songCount") or 0),
            duration=dur,
            year=str(yr) if yr else None,
            has_art=bool(art_url),
            art_url=art_url,
        )

    def _normalize_track_item(self, it: Dict[str, Any], index: int = 0) -> TrackMetadata:
        tid = str(it.get("id") or "")
        dur = _ms_to_sec(it.get("duration"))
        art_url = self._register_art_url(tid, it.get("imageUrl"))
        return TrackMetadata(
            id=tid or None,
            index=index,
            title=it.get("name") or "",
            artist=it.get("artistName") or "",
            album=it.get("album") or "",
            length=dur,
            pretty_length=format_duration(dur),
            has_art=bool(art_url),
            art_url=art_url,
            is_local=True,
        )

    def _normalize_radio_item(self, it: Dict[str, Any]) -> RadioStation:
        rid = str(it.get("id") or "")
        art_url = self._register_art_url(rid, it.get("imageUrl"))
        return RadioStation(
            id=rid,
            name=it.get("name") or "",
            homepage_url=it.get("homepageUrl"),
            has_art=bool(art_url),
            art_url=art_url,
        )

    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._connection_loop())
        logger.info("Feishin WebSocket client loop started (target ws://%s:%d).", settings.FEISHIN_HOST, settings.FEISHIN_PORT)

    async def close(self) -> None:
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        if self._ws is not None:
            try:
                await self._ws.close()
            except Exception:
                pass
            self._ws = None
        self._fail_all_pending("Feishin client shutting down")
        self._set_connected(False)

    def _fail_all_pending(self, reason: str) -> None:
        for rid, fut in list(self._pending.items()):
            if not fut.done():
                fut.set_exception(ConnectionError(reason))
        self._pending.clear()
        if self._proxy_future and not self._proxy_future.done():
            self._proxy_future.set_exception(ConnectionError(reason))
        self._proxy_future = None

    def _set_connected(self, connected: bool) -> None:
        changed = self.status.feishin_connected != connected
        self.status.feishin_connected = connected
        if not connected:
            self.status.state = "Idle"
        if changed:
            self._emit("feishin_connection_changed", connected)
            self._emit("state_changed", self.status.state)

    async def _connection_loop(self) -> None:
        ws_url = f"ws://{settings.FEISHIN_HOST}:{settings.FEISHIN_PORT}"
        backoff = 1.0
        while self._running:
            try:
                async with websockets.connect(
                    ws_url,
                    open_timeout=5,
                    ping_interval=15,
                    ping_timeout=10,
                    max_size=16 * 1024 * 1024,
                ) as ws:
                    self._ws = ws
                    # Authenticate immediately if credentials configured
                    if settings.FEISHIN_USERNAME or settings.FEISHIN_PASSWORD:
                        raw_creds = f"{settings.FEISHIN_USERNAME}:{settings.FEISHIN_PASSWORD}".encode("utf-8")
                        b64 = base64.b64encode(raw_creds).decode("ascii")
                        await ws.send(json.dumps({
                            "event": "authenticate",
                            "header": f"Basic {b64}",
                        }))
                    logger.info("Connected to Feishin Remote Server at %s", ws_url)
                    backoff = 1.0
                    # Wait for first authenticated event (state) to flip connected=True
                    async for raw_msg in ws:
                        try:
                            payload = json.loads(raw_msg)
                        except json.JSONDecodeError:
                            continue
                        self._handle_event(payload)
            except asyncio.CancelledError:
                break
            except ConnectionClosed as cc:
                logger.info("Feishin WS closed (code=%s, reason=%s)", cc.code, cc.reason)
            except OSError:
                # Feishin desktop app is likely closed
                pass
            except Exception as e:
                logger.warning("Feishin WS error: %s", e)
            finally:
                self._ws = None
                self._fail_all_pending("Feishin connection lost")
                self._set_connected(False)

            if self._running:
                await asyncio.sleep(backoff)
                backoff = min(backoff * 1.5, 4.0)

    def _handle_event(self, payload: Dict[str, Any]) -> None:
        event = payload.get("event")
        data = payload.get("data")

        if event == "state" and isinstance(data, dict):
            self._set_connected(True)
            if "volume" in data and data["volume"] is not None:
                self.status.volume = max(0, min(100, int(round(float(data["volume"])))))
            if "status" in data and data["status"] is not None:
                self.status.state = _map_playback_state(str(data["status"]))
            if "repeat" in data and data["repeat"] is not None:
                rep = str(data["repeat"])
                self.status.repeat_label = rep
                self.status.repeat_mode = _repeat_to_int(rep)
            if "shuffle" in data and data["shuffle"] is not None:
                sh = bool(data["shuffle"])
                self.status.shuffle = sh
                self.status.shuffle_mode = 1 if sh else 0
            if "position" in data and data["position"] is not None:
                self.status.position = max(0.0, float(data["position"]))
            if "song" in data:
                trk = self._normalize_song(data["song"])
                self.status.current_track = trk
                self.status.duration = trk.length if trk else 0
            self._emit("status_updated", self.status.model_dump())

        elif event == "playback":
            self._set_connected(True)
            self.status.state = _map_playback_state(str(data))
            self._emit("state_changed", self.status.state)

        elif event == "song":
            trk = self._normalize_song(data if isinstance(data, dict) else None)
            self.status.current_track = trk
            self.status.duration = trk.length if trk else 0
            if trk:
                self.status.position = 0.0
                self._last_emitted_pos = 0
            self._emit("track_changed", trk.model_dump() if trk else None)

        elif event == "position":
            try:
                pos = max(0.0, float(data))
            except (TypeError, ValueError):
                return
            self.status.position = pos
            pos_int = int(pos)
            if pos_int != self._last_emitted_pos:
                self._last_emitted_pos = pos_int
                self._emit("position_changed", pos)

        elif event == "volume":
            try:
                vol = max(0, min(100, int(round(float(data)))))
            except (TypeError, ValueError):
                return
            if vol != self.status.volume:
                self.status.volume = vol
                self._emit("volume_changed", vol)

        elif event == "repeat":
            rep = str(data or "none")
            self.status.repeat_label = rep
            self.status.repeat_mode = _repeat_to_int(rep)
            self._emit("repeat_changed", {"mode": self.status.repeat_mode, "label": rep})

        elif event == "shuffle":
            sh = bool(data)
            self.status.shuffle = sh
            self.status.shuffle_mode = 1 if sh else 0
            self._emit("shuffle_changed", {"mode": self.status.shuffle_mode, "shuffle": sh})

        elif event == "favorite" and isinstance(data, dict):
            fav = bool(data.get("favorite"))
            sid = str(data.get("id") or "")
            if self.status.current_track and self.status.current_track.id == sid:
                self.status.current_track.user_favorite = fav
            self._emit("favorite_changed", {"id": sid, "favorite": fav})

        elif event == "rating" and isinstance(data, dict):
            rating = data.get("rating")
            sid = str(data.get("id") or "")
            if self.status.current_track and self.status.current_track.id == sid:
                self.status.current_track.user_rating = rating
            self._emit("rating_changed", {"id": sid, "rating": rating})

        elif event == "queue-state" and isinstance(data, dict):
            self.queue_state = self._normalize_queue(data)
            self._emit("queue_updated", self.queue_state.model_dump())

        elif event == "radio-status" and isinstance(data, dict):
            self.radio_status = data
            self.status.radio_active = bool(data.get("isActive"))
            self._emit("radio_status_changed", data)

        elif event == "accent-color":
            self.status.accent_color = data if isinstance(data, dict) else None
            self._emit("accent_color_changed", self.status.accent_color)

        elif event == "confirm-queue-changes-setting":
            self.status.confirm_queue_changes = bool(data)

        elif event in ("playlists-response", "albums-response", "tracks-response", "radio-response", "operation-ack"):
            if isinstance(data, dict):
                rid = data.get("requestId")
                fut = self._pending.pop(rid, None) if rid else None
                if fut and not fut.done():
                    fut.set_result(data)

        elif event == "proxy":
            if self._proxy_future and not self._proxy_future.done() and isinstance(data, str):
                try:
                    self._proxy_future.set_result(base64.b64decode(data))
                except Exception as e:
                    self._proxy_future.set_exception(e)

        elif event == "error":
            logger.debug("Feishin remote error event: %s", data)
            if self._proxy_future and not self._proxy_future.done():
                self._proxy_future.set_exception(RuntimeError(str(data)))

    async def _send(self, payload: Dict[str, Any]) -> None:
        if not self._ws or not self.status.feishin_connected:
            raise ConnectionError("Feishin is not connected")
        async with self._send_lock:
            await self._ws.send(json.dumps(payload))

    async def _request(self, payload: Dict[str, Any], timeout: float = 12.0) -> Dict[str, Any]:
        if not self._ws or not self.status.feishin_connected:
            raise ConnectionError("Feishin is not connected")
        rid = str(uuid.uuid4())
        payload = {**payload, "requestId": rid}
        loop = asyncio.get_running_loop()
        fut = loop.create_future()
        self._pending[rid] = fut
        try:
            async with self._send_lock:
                await self._ws.send(json.dumps(payload))
            return await asyncio.wait_for(fut, timeout=timeout)
        except Exception:
            self._pending.pop(rid, None)
            raise

    # --- Playback controls ---
    async def play(self) -> None:
        await self._send({"event": "play"})

    async def pause(self) -> None:
        await self._send({"event": "pause"})

    async def stop(self) -> None:
        await self._send({"event": "pause"})

    async def play_pause(self) -> None:
        if self.status.state == "Playing":
            await self.pause()
        else:
            await self.play()

    async def next(self) -> None:
        await self._send({"event": "next"})

    async def previous(self) -> None:
        await self._send({"event": "previous"})

    async def set_volume(self, volume: int) -> None:
        clamped = max(0, min(100, int(volume)))
        await self._send({"event": "volume", "volume": clamped})

    async def set_track_position(self, position: float) -> None:
        clamped = max(0.0, float(position))
        if self.status.duration > 0:
            clamped = min(clamped, float(self.status.duration))
        await self._send({"event": "position", "position": clamped})
        self.status.position = clamped

    async def toggle_shuffle(self) -> None:
        await self._send({"event": "shuffle"})

    async def set_shuffle(self, mode: Optional[int] = None) -> None:
        if mode is None:
            await self.toggle_shuffle()
            return
        want = bool(mode)
        if want != self.status.shuffle:
            await self.toggle_shuffle()

    async def toggle_repeat(self) -> None:
        await self._send({"event": "repeat"})

    async def set_repeat(self, mode: Optional[int] = None) -> None:
        if mode is None:
            await self.toggle_repeat()
            return
        # Feishin cycles none -> all -> one -> none; map requested mode cleanly
        if mode == self.status.repeat_mode:
            return
        order = [0, 3, 1]  # none -> all -> one
        if self.status.repeat_mode in order and mode in order:
            steps = (order.index(mode) - order.index(self.status.repeat_mode)) % 3
            for _ in range(steps):
                await self.toggle_repeat()
                await asyncio.sleep(0.05)
        else:
            await self.toggle_repeat()

    async def set_favorite(self, favorite: bool, song_id: Optional[str] = None) -> None:
        target_id = song_id or (self.status.current_track.id if self.status.current_track else None)
        if not target_id:
            raise ValueError("No active track")
        await self._send({"event": "favorite", "id": target_id, "favorite": bool(favorite)})

    async def set_rating(self, rating: int, song_id: Optional[str] = None) -> None:
        target_id = song_id or (self.status.current_track.id if self.status.current_track else None)
        if not target_id:
            raise ValueError("No active track")
        clamped = max(0, min(5, int(rating)))
        await self._send({"event": "rating", "id": target_id, "rating": clamped})

    # --- Queue controls ---
    async def queue_jump(self, unique_id: str) -> None:
        await self._send({"event": "queue-jump", "uniqueId": unique_id})

    async def remove_from_queue(self, unique_id: str) -> None:
        await self._send({"event": "remove-from-queue", "uniqueId": unique_id})

    async def reorder_queue(self, unique_id: str, target_unique_id: str, edge: str = "top") -> None:
        clean_edge = "bottom" if edge == "bottom" else "top"
        await self._send({
            "event": "reorder-queue",
            "uniqueId": unique_id,
            "targetUniqueId": target_unique_id,
            "edge": clean_edge,
        })

    async def clear_queue(self) -> Dict[str, Any]:
        return await self._request({"event": "clear-queue"})

    # --- Library / Browse / Play ---
    def _clean_play_type(self, play_type: str) -> str:
        return play_type if play_type in VALID_PLAY_TYPES else "now"

    async def get_playlists(self, start_index: int = 0, limit: int = 100, search_term: str = "") -> Dict[str, Any]:
        resp = await self._request({
            "event": "playlists-request",
            "startIndex": max(0, int(start_index)),
            "limit": max(1, min(200, int(limit))),
            "searchTerm": search_term or "",
        })
        items = [self._normalize_playlist_item(it) for it in (resp.get("items") or []) if isinstance(it, dict)]
        if not search_term and start_index == 0:
            self.playlists_count = len(items)
        return {"has_more": bool(resp.get("hasMore")), "items": items}

    async def get_albums(self, start_index: int = 0, limit: int = 60, search_term: str = "") -> Dict[str, Any]:
        resp = await self._request({
            "event": "albums-request",
            "startIndex": max(0, int(start_index)),
            "limit": max(1, min(200, int(limit))),
            "searchTerm": search_term or "",
        })
        items = [self._normalize_album_item(it) for it in (resp.get("items") or []) if isinstance(it, dict)]
        if not search_term and start_index == 0:
            self.albums_count = max(self.albums_count, len(items))
        return {"has_more": bool(resp.get("hasMore")), "items": items}

    async def get_tracks(self, start_index: int = 0, limit: int = 60, search_term: str = "") -> Dict[str, Any]:
        resp = await self._request({
            "event": "tracks-request",
            "startIndex": max(0, int(start_index)),
            "limit": max(1, min(200, int(limit))),
            "searchTerm": search_term or "",
        })
        items = [
            self._normalize_track_item(it, index=start_index + idx)
            for idx, it in enumerate(resp.get("items") or [])
            if isinstance(it, dict)
        ]
        if not search_term and start_index == 0:
            self.tracks_count = max(self.tracks_count, len(items))
        return {"has_more": bool(resp.get("hasMore")), "items": items}

    async def get_radios(self, start_index: int = 0, limit: int = 50, search_term: str = "") -> Dict[str, Any]:
        resp = await self._request({
            "event": "radio-request",
            "startIndex": max(0, int(start_index)),
            "limit": max(1, min(200, int(limit))),
            "searchTerm": search_term or "",
        })
        items = [self._normalize_radio_item(it) for it in (resp.get("items") or []) if isinstance(it, dict)]
        return {"has_more": bool(resp.get("hasMore")), "items": items}

    async def play_track(self, track_id: str, play_type: str = "now") -> Dict[str, Any]:
        return await self._request({"event": "play-track", "id": track_id, "playType": self._clean_play_type(play_type)})

    async def play_track_radio(self, track_id: str, play_type: str = "now") -> Dict[str, Any]:
        return await self._request({"event": "play-track-radio", "id": track_id, "playType": self._clean_play_type(play_type)})

    async def play_album(self, album_id: str, play_type: str = "now") -> Dict[str, Any]:
        return await self._request({"event": "play-album", "id": album_id, "playType": self._clean_play_type(play_type)})

    async def play_playlist(self, playlist_id: str, play_type: str = "now") -> Dict[str, Any]:
        return await self._request({"event": "play-playlist", "id": playlist_id, "playType": self._clean_play_type(play_type)})

    async def play_radio(self, radio_id: str) -> None:
        await self._send({"event": "play-radio", "id": radio_id})

    async def add_to_playlist(self, playlist_id: str, song_id: str) -> Dict[str, Any]:
        return await self._request({"event": "add-to-playlist", "playlistId": playlist_id, "songId": song_id})

    async def fetch_current_artwork_via_proxy(self, timeout: float = 5.0) -> Optional[bytes]:
        if not self._ws or not self.status.feishin_connected:
            return None
        async with self._proxy_lock:
            if not self._ws or not self.status.feishin_connected:
                return None
            loop = asyncio.get_running_loop()
            fut = loop.create_future()
            self._proxy_future = fut
            try:
                await self._send({"event": "proxy"})
                return await asyncio.wait_for(fut, timeout=timeout)
            except Exception:
                return None
            finally:
                if self._proxy_future is fut:
                    self._proxy_future = None


feishin_client = FeishinClient()
