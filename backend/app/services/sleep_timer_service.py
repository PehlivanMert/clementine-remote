import asyncio
from typing import Any, Dict, Optional
from ..logging_config import logger


class SleepTimerService:
    def __init__(self, feishin_client=None, ws_manager=None):
        self._client = feishin_client
        self._manager = ws_manager
        self._active = False
        self._remaining_seconds = 0.0
        self._initial_volume = 100
        self._is_fading = False
        self._task: Optional[asyncio.Task] = None

    def _get_client(self):
        if self._client:
            return self._client
        from ..adapters.feishin.client import feishin_client
        return feishin_client

    def _get_manager(self):
        if self._manager:
            return self._manager
        from ..websocket.manager import manager
        return manager

    def get_status(self) -> Dict[str, Any]:
        return {
            "active": self._active,
            "remaining_seconds": max(0, int(self._remaining_seconds)),
            "initial_volume": self._initial_volume,
            "is_fading": self._is_fading,
        }

    def start_timer(
        self,
        duration_minutes: Optional[int] = None,
        duration_seconds: Optional[int] = None,
        end_of_track: bool = False,
    ) -> Dict[str, Any]:
        client = self._get_client()

        if self._task and not self._task.done():
            self._task.cancel()
            self._task = None

        if end_of_track:
            duration = float(getattr(client.status, "duration", 0))
            position = float(getattr(client.status, "position", 0))
            remaining = max(10.0, duration - position)
        elif duration_seconds is not None:
            remaining = float(duration_seconds)
        elif duration_minutes is not None:
            remaining = float(duration_minutes * 60)
        else:
            remaining = 30.0 * 60.0

        self._active = True
        self._remaining_seconds = remaining
        self._initial_volume = int(getattr(client.status, "volume", 100))
        self._is_fading = False

        self._task = asyncio.create_task(self._run_loop())
        self._broadcast_state()

        logger.info("Sleep timer started: %.0fs remaining, initial volume: %d%%", remaining, self._initial_volume)
        return self.get_status()

    async def cancel_timer(self) -> Dict[str, Any]:
        if self._task and not self._task.done():
            self._task.cancel()
            self._task = None

        client = self._get_client()
        if self._is_fading:
            try:
                await client.set_volume(self._initial_volume)
            except Exception as e:
                logger.debug("Error restoring volume on timer cancel: %s", e)

        self._active = False
        self._remaining_seconds = 0.0
        self._is_fading = False
        self._broadcast_state()
        logger.info("Sleep timer cancelled.")
        return self.get_status()

    async def _run_loop(self) -> None:
        client = self._get_client()
        fade_duration = 60.0
        try:
            while self._remaining_seconds > 0:
                await asyncio.sleep(1.0)
                self._remaining_seconds -= 1.0

                if self._remaining_seconds <= fade_duration:
                    self._is_fading = True
                    ratio = max(0.0, self._remaining_seconds / fade_duration)
                    target_vol = max(0, int(round(self._initial_volume * ratio)))
                    try:
                        await client.set_volume(target_vol)
                    except Exception as e:
                        logger.debug("Error fading volume: %s", e)
                    self._broadcast_state()
                elif int(self._remaining_seconds) % 5 == 0:
                    self._broadcast_state()

            logger.info("Sleep timer reached zero. Pausing playback and restoring volume...")
            try:
                await client.pause()
                await asyncio.sleep(0.5)
                await client.set_volume(self._initial_volume)
            except Exception as e:
                logger.debug("Error during sleep timer completion: %s", e)

            self._active = False
            self._is_fading = False
            self._remaining_seconds = 0.0
            self._broadcast_state()
        except asyncio.CancelledError:
            pass

    def _broadcast_state(self) -> None:
        try:
            manager = self._get_manager()
            asyncio.create_task(
                manager.broadcast({"event": "sleep_timer_updated", "data": self.get_status()})
            )
        except Exception:
            pass


sleep_timer_service = SleepTimerService()
