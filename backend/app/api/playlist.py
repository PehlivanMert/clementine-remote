from fastapi import APIRouter, Depends, HTTPException, Query
from ..adapters.feishin.client import feishin_client
from ..models.playlist import (
    AddToPlaylistRequest,
    PlayByIdRequest,
    PlayRadioRequest,
    QueueJumpRequest,
    QueueRemoveRequest,
    QueueReorderRequest,
    QueueState,
)
from ..security import require_auth

router = APIRouter(prefix="/api/playlist", tags=["playlist"])
queue_router = APIRouter(prefix="/api/queue", tags=["queue"])
radio_router = APIRouter(prefix="/api/radio", tags=["radio"])


def _conn_err(e: Exception):
    if isinstance(e, ConnectionError):
        raise HTTPException(status_code=503, detail="Feishin is not connected")
    if isinstance(e, TimeoutError):
        raise HTTPException(status_code=504, detail="Feishin timed out")
    raise HTTPException(status_code=502, detail=str(e))


@router.get("/")
async def get_playlists(
    start_index: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
    q: str = Query(""),
    auth: bool = Depends(require_auth),
):
    try:
        return await feishin_client.get_playlists(start_index=start_index, limit=limit, search_term=q)
    except Exception as e:
        _conn_err(e)


@router.post("/play")
async def play_playlist(req: PlayByIdRequest, auth: bool = Depends(require_auth)):
    try:
        ack = await feishin_client.play_playlist(req.id, play_type=req.play_type)
        if ack.get("error"):
            raise HTTPException(status_code=502, detail=str(ack["error"]))
        return {"status": "ok", "id": req.id, "play_type": req.play_type}
    except HTTPException:
        raise
    except Exception as e:
        _conn_err(e)


@router.post("/add_song")
async def add_song_to_playlist(req: AddToPlaylistRequest, auth: bool = Depends(require_auth)):
    try:
        ack = await feishin_client.add_to_playlist(req.playlist_id, req.song_id)
        if ack.get("error"):
            raise HTTPException(status_code=502, detail=str(ack["error"]))
        return {"status": "ok", "playlist_id": req.playlist_id, "song_id": req.song_id}
    except HTTPException:
        raise
    except Exception as e:
        _conn_err(e)


# --- Live Queue ---
@queue_router.get("", response_model=QueueState)
@queue_router.get("/", response_model=QueueState)
async def get_queue(auth: bool = Depends(require_auth)):
    return feishin_client.queue_state


@queue_router.post("/jump")
async def queue_jump(req: QueueJumpRequest, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.queue_jump(req.unique_id)
        return {"status": "ok", "unique_id": req.unique_id}
    except Exception as e:
        _conn_err(e)


@queue_router.post("/remove")
async def queue_remove(req: QueueRemoveRequest, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.remove_from_queue(req.unique_id)
        return {"status": "ok", "unique_id": req.unique_id}
    except Exception as e:
        _conn_err(e)


@queue_router.post("/reorder")
async def queue_reorder(req: QueueReorderRequest, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.reorder_queue(req.unique_id, req.target_unique_id, edge=req.edge)
        return {"status": "ok"}
    except Exception as e:
        _conn_err(e)


@queue_router.post("/clear")
async def queue_clear(auth: bool = Depends(require_auth)):
    try:
        ack = await feishin_client.clear_queue()
        if ack.get("error"):
            raise HTTPException(status_code=502, detail=str(ack["error"]))
        return {"status": "ok"}
    except HTTPException:
        raise
    except Exception as e:
        _conn_err(e)


# --- Radio ---
@radio_router.get("")
@radio_router.get("/")
async def get_radios(
    start_index: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    q: str = Query(""),
    auth: bool = Depends(require_auth),
):
    try:
        res = await feishin_client.get_radios(start_index=start_index, limit=limit, search_term=q)
        return {**res, "status": feishin_client.radio_status}
    except Exception as e:
        _conn_err(e)


@radio_router.post("/play")
async def play_radio(req: PlayRadioRequest, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.play_radio(req.id)
        return {"status": "ok", "id": req.id}
    except Exception as e:
        _conn_err(e)
