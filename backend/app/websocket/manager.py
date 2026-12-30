import asyncio
import json
import logging
from typing import Any, Dict, Optional, Set
from fastapi import WebSocket

from ..adapters.feishin.client import feishin_client

logger = logging.getLogger("websocket_manager")


def serialize_for_ws(obj: Any) -> Any:
    if hasattr(obj, "model_dump"):
        return obj.model_dump()
    if hasattr(obj, "dict"):
        return obj.dict()
    if isinstance(obj, dict):
        return {str(k): serialize_for_ws(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [serialize_for_ws(item) for item in obj]
    return obj


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: Set[WebSocket] = set()
        self._heartbeat_task: Optional[asyncio.Task] = None
        feishin_client.add_listener(self._on_feishin_event)

    def _on_feishin_event(self, event_type: str, data: Any) -> None:
        payload = {
            "event": event_type,
            "data": serialize_for_ws(data),
        }
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(self.broadcast(payload))
        except RuntimeError:
            pass

    async def connect(self, websocket: WebSocket, already_accepted: bool = False) -> None:
        if not already_accepted:
            await websocket.accept()
        self.active_connections.add(websocket)
        logger.info("WebSocket client connected. Total clients: %d", len(self.active_connections))

        snapshot = {
            "event": "initial_state",
            "data": {
                "status": feishin_client.status.model_dump(),
                "queue": feishin_client.queue_state.model_dump(),
                "radio_status": feishin_client.radio_status,
            },
        }
        await websocket.send_text(json.dumps(snapshot, default=str))

    def disconnect(self, websocket: WebSocket) -> None:
        self.active_connections.discard(websocket)
        logger.info("WebSocket client disconnected. Total clients: %d", len(self.active_connections))

    async def disconnect_all(self, code: int = 1008) -> None:
        conns = list(self.active_connections)
        self.active_connections.clear()
        for conn in conns:
            try:
                await conn.close(code=code)
            except Exception:
                pass

    async def broadcast(self, message: Dict[str, Any]) -> None:
        if not self.active_connections:
            return
        try:
            text = json.dumps(message, default=lambda o: o.model_dump() if hasattr(o, "model_dump") else str(o))
        except Exception as e:
            logger.error("Failed to serialize WS message %s: %s", message.get("event"), e)
            return

        disconnected = set()
        for connection in list(self.active_connections):
            try:
                await connection.send_text(text)
            except Exception:
                disconnected.add(connection)

        for conn in disconnected:
            self.disconnect(conn)

    async def start_heartbeat(self) -> None:
        while True:
            try:
                await asyncio.sleep(15)
                await self.broadcast({"event": "ping", "timestamp": asyncio.get_running_loop().time()})
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.warning("WS heartbeat error: %s", e)


manager = ConnectionManager()
