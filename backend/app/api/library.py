import asyncio
from fastapi import APIRouter, Depends, HTTPException, Query
from ..adapters.feishin.client import feishin_client
from ..models.playlist import PlayByIdRequest
from ..security import require_auth

router = APIRouter(prefix="/api/library", tags=["library"])


def _conn_err(e: Exception):
    if isinstance(e, ConnectionError):
        raise HTTPException(status_code=503, detail="Feishin is not connected")
    if isinstance(e, TimeoutError):
        raise HTTPException(status_code=504, detail="Feishin timed out")
    raise HTTPException(status_code=502, detail=str(e))


@router.get("/albums")
async def get_albums(
    start_index: int = Query(0, ge=0),
    limit: int = Query(60, ge=1, le=200),
    q: str = Query(""),
    auth: bool = Depends(require_auth),
):
    try:
        return await feishin_client.get_albums(start_index=start_index, limit=limit, search_term=q)
    except Exception as e:
        _conn_err(e)


@router.get("/tracks")
async def get_tracks(
    start_index: int = Query(0, ge=0),
    limit: int = Query(60, ge=1, le=200),
    q: str = Query(""),
    auth: bool = Depends(require_auth),
):
    try:
        return await feishin_client.get_tracks(start_index=start_index, limit=limit, search_term=q)
    except Exception as e:
        _conn_err(e)


@router.post("/play_album")
async def play_album(req: PlayByIdRequest, auth: bool = Depends(require_auth)):
    try:
        ack = await feishin_client.play_album(req.id, play_type=req.play_type)
        if ack.get("error"):
            raise HTTPException(status_code=502, detail=str(ack["error"]))
        return {"status": "ok", "id": req.id, "play_type": req.play_type}
    except HTTPException:
        raise
    except Exception as e:
        _conn_err(e)


@router.post("/play_track")
async def play_track(req: PlayByIdRequest, auth: bool = Depends(require_auth)):
    try:
        ack = await feishin_client.play_track(req.id, play_type=req.play_type)
        if ack.get("error"):
            raise HTTPException(status_code=502, detail=str(ack["error"]))
        return {"status": "ok", "id": req.id, "play_type": req.play_type}
    except HTTPException:
        raise
    except Exception as e:
        _conn_err(e)


@router.post("/play_track_radio")
async def play_track_radio(req: PlayByIdRequest, auth: bool = Depends(require_auth)):
    try:
        ack = await feishin_client.play_track_radio(req.id, play_type=req.play_type)
        if ack.get("error"):
            raise HTTPException(status_code=502, detail=str(ack["error"]))
        return {"status": "ok", "id": req.id, "play_type": req.play_type}
    except HTTPException:
        raise
    except Exception as e:
        _conn_err(e)


@router.get("/search")
async def search(
    q: str = Query(""),
    limit: int = Query(25, ge=1, le=100),
    auth: bool = Depends(require_auth),
):
    term = q.strip()
    if not term:
        return {"query": "", "tracks": [], "albums": [], "playlists": [], "radios": []}
    try:
        tracks_res, albums_res, playlists_res, radios_res = await asyncio.gather(
            feishin_client.get_tracks(start_index=0, limit=limit, search_term=term),
            feishin_client.get_albums(start_index=0, limit=limit, search_term=term),
            feishin_client.get_playlists(start_index=0, limit=limit, search_term=term),
            feishin_client.get_radios(start_index=0, limit=limit, search_term=term),
            return_exceptions=True,
        )

        def safe_items(r):
            return [] if isinstance(r, BaseException) else r.get("items", [])

        if all(isinstance(r, ConnectionError) for r in (tracks_res, albums_res, playlists_res, radios_res)):
            raise ConnectionError("Feishin is not connected")

        return {
            "query": term,
            "tracks": safe_items(tracks_res),
            "albums": safe_items(albums_res),
            "playlists": safe_items(playlists_res),
            "radios": safe_items(radios_res),
        }
    except Exception as e:
        _conn_err(e)
