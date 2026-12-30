from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from ..adapters.feishin.client import feishin_client
from ..services.lyrics_service import lyrics_service
from ..services.sleep_timer_service import sleep_timer_service
from ..models.player import (
    PlayerStatus, VolumeCommand, SeekCommand, ShuffleCommand, RepeatCommand,
    FavoriteCommand, RatingCommand, TrackRadioCommand, SleepTimerRequest,
)
from ..security import require_auth

router = APIRouter(prefix="/api/player", tags=["player"])


def _handle_conn_error(e: Exception):
    if isinstance(e, ConnectionError):
        raise HTTPException(status_code=503, detail="Feishin is not connected")
    if isinstance(e, ValueError):
        raise HTTPException(status_code=400, detail=str(e))
    raise HTTPException(status_code=502, detail=str(e))


@router.get("/lyrics")
async def get_lyrics(
    artist: Optional[str] = Query(None),
    title: Optional[str] = Query(None),
    album: Optional[str] = Query(None),
    duration: Optional[int] = Query(None),
    auth: bool = Depends(require_auth),
):
    cur = feishin_client.status.current_track
    is_custom = bool(artist or title)
    target_artist = artist or (cur.artist if cur else "")
    target_title = title or (cur.title if cur else "")
    target_album = album or ("" if is_custom else (cur.album if cur else ""))
    target_duration = duration or (0 if is_custom else (cur.length if cur else 0))

    if not target_artist or not target_title:
        return {"synced": False, "lines": [], "plain": "Şarkı bilgisi eksik.", "source": "none"}

    return await lyrics_service.fetch_lyrics(
        artist=target_artist,
        title=target_title,
        album=target_album,
        duration=target_duration,
    )


@router.get("/status", response_model=PlayerStatus)
async def get_status(auth: bool = Depends(require_auth)):
    return feishin_client.status


@router.post("/play")
async def play(auth: bool = Depends(require_auth)):
    try:
        await feishin_client.play()
        return {"status": "ok"}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/pause")
async def pause(auth: bool = Depends(require_auth)):
    try:
        await feishin_client.pause()
        return {"status": "ok"}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/play_pause")
async def play_pause(auth: bool = Depends(require_auth)):
    try:
        await feishin_client.play_pause()
        return {"status": "ok"}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/stop")
async def stop(auth: bool = Depends(require_auth)):
    try:
        await feishin_client.stop()
        return {"status": "ok"}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/next")
async def next_track(auth: bool = Depends(require_auth)):
    try:
        await feishin_client.next()
        return {"status": "ok"}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/previous")
async def previous_track(auth: bool = Depends(require_auth)):
    try:
        await feishin_client.previous()
        return {"status": "ok"}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/volume")
async def set_volume(cmd: VolumeCommand, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.set_volume(cmd.volume)
        return {"status": "ok", "volume": max(0, min(100, cmd.volume))}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/seek")
async def set_position(cmd: SeekCommand, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.set_track_position(cmd.position)
        return {"status": "ok", "position": cmd.position}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/shuffle")
async def set_shuffle(cmd: Optional[ShuffleCommand] = None, auth: bool = Depends(require_auth)):
    try:
        mode = cmd.mode if cmd else None
        await feishin_client.set_shuffle(mode)
        return {"status": "ok", "shuffle_mode": feishin_client.status.shuffle_mode}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/repeat")
async def set_repeat(cmd: Optional[RepeatCommand] = None, auth: bool = Depends(require_auth)):
    try:
        mode = cmd.mode if cmd else None
        await feishin_client.set_repeat(mode)
        return {"status": "ok", "repeat_mode": feishin_client.status.repeat_mode}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/favorite")
async def set_favorite(cmd: FavoriteCommand, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.set_favorite(cmd.favorite, song_id=cmd.id)
        return {"status": "ok", "favorite": cmd.favorite}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/rating")
async def set_rating(cmd: RatingCommand, auth: bool = Depends(require_auth)):
    try:
        await feishin_client.set_rating(cmd.rating, song_id=cmd.id)
        return {"status": "ok", "rating": max(0, min(5, cmd.rating))}
    except Exception as e:
        _handle_conn_error(e)


@router.post("/track_radio")
async def start_track_radio(cmd: Optional[TrackRadioCommand] = None, auth: bool = Depends(require_auth)):
    try:
        target_id = (cmd.id if cmd else None) or (
            feishin_client.status.current_track.id if feishin_client.status.current_track else None
        )
        if not target_id:
            raise ValueError("No active track")
        play_type = cmd.play_type if cmd else "now"
        ack = await feishin_client.play_track_radio(target_id, play_type=play_type)
        if ack.get("error"):
            raise HTTPException(status_code=502, detail=str(ack["error"]))
        return {"status": "ok", "id": target_id}
    except HTTPException:
        raise
    except Exception as e:
        _handle_conn_error(e)


@router.get("/sleep-timer")
async def get_sleep_timer(auth: bool = Depends(require_auth)):
    return sleep_timer_service.get_status()


@router.post("/sleep-timer")
async def start_sleep_timer(req: SleepTimerRequest, auth: bool = Depends(require_auth)):
    return sleep_timer_service.start_timer(
        duration_minutes=req.duration_minutes,
        duration_seconds=req.duration_seconds,
        end_of_track=req.end_of_track,
    )


@router.delete("/sleep-timer")
async def cancel_sleep_timer(auth: bool = Depends(require_auth)):
    return await sleep_timer_service.cancel_timer()
