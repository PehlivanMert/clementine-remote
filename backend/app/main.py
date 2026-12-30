import asyncio
import json
import os
import re
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .adapters.feishin.client import feishin_client
from .api import artwork, auth, library, player, playlist, system
from .config import settings
from .logging_config import logger, setup_logging
from .security import verify_token_string
from .services.lyrics_service import lyrics_service
from .websocket.manager import manager

_ORIGIN_REGEX = re.compile(settings.CORS_ORIGIN_REGEX)
_BLOCKED_SPA_EXACT = {"docs", "redoc", "openapi.json"}
_BLOCKED_SPA_PREFIXES = ("docs/", "redoc/")


def _is_allowed_origin(origin: str) -> bool:
    if origin in settings.CORS_ORIGINS:
        return True
    return bool(_ORIGIN_REGEX.fullmatch(origin))


@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    logger.info("Starting Feishin Web Remote Backend v%s...", settings.VERSION)
    await feishin_client.start()
    heartbeat_task = asyncio.create_task(manager.start_heartbeat())
    yield
    logger.info("Shutting down Feishin Web Remote...")
    heartbeat_task.cancel()
    try:
        await heartbeat_task
    except asyncio.CancelledError:
        pass
    await manager.disconnect_all(code=1001)
    await feishin_client.close()
    await artwork.close_http_client()
    await lyrics_service.close()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(player.router)
app.include_router(playlist.router)
app.include_router(playlist.queue_router)
app.include_router(playlist.radio_router)
app.include_router(library.router)
app.include_router(artwork.router)
app.include_router(system.router)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    origin = websocket.headers.get("origin")
    if origin is not None and not _is_allowed_origin(origin):
        logger.warning("WS rejected due to disallowed Origin: %s", origin)
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    cookie_token = websocket.cookies.get("token")
    already_accepted = False
    if not verify_token_string(cookie_token):
        await websocket.accept()
        already_accepted = True
        try:
            raw_auth = await asyncio.wait_for(websocket.receive_text(), timeout=5.0)
            msg = json.loads(raw_auth)
            if isinstance(msg, dict) and (msg.get("event") == "auth" or msg.get("type") == "auth"):
                tok = msg.get("token")
                msg_token = tok if isinstance(tok, str) else None
            else:
                msg_token = None
        except Exception:
            msg_token = None
        if not verify_token_string(msg_token):
            logger.warning("Unauthorized WS attempt rejected from %s", websocket.client)
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

    await manager.connect(websocket, already_accepted=already_accepted)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text('{"event":"pong"}')
            elif data.startswith("{"):
                # Ignore redundant first-message auth frames after cookie auth
                continue
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.debug("WS error: %s", e)
        manager.disconnect(websocket)


dist_dir = settings.FRONTEND_DIST_DIR
if os.path.exists(dist_dir):
    assets_dir = os.path.join(dist_dir, "assets")
    if os.path.isdir(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.api_route("/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    async def serve_spa(full_path: str):
        normalized_path = full_path.lstrip("/")
        if (
            normalized_path == "api"
            or normalized_path.startswith("api/")
            or normalized_path in _BLOCKED_SPA_EXACT
            or normalized_path.startswith(_BLOCKED_SPA_PREFIXES)
        ):
            return JSONResponse(status_code=404, content={"detail": "Not found"})

        no_cache_headers = {
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0",
        }
        if normalized_path == "sw.js":
            sw_path = os.path.join(dist_dir, "sw.js")
            if os.path.isfile(sw_path):
                return FileResponse(
                    sw_path,
                    media_type="application/javascript",
                    headers={**no_cache_headers, "Service-Worker-Allowed": "/"},
                )

        dist_real = os.path.realpath(dist_dir)
        file_path = os.path.realpath(os.path.join(dist_real, normalized_path))
        if (file_path == dist_real or file_path.startswith(dist_real + os.sep)) and os.path.isfile(file_path):
            headers = no_cache_headers if (
                normalized_path in ("manifest.webmanifest", "index.html") or normalized_path.endswith(".html")
            ) else {}
            media_type = "application/manifest+json" if normalized_path == "manifest.webmanifest" else None
            return FileResponse(file_path, media_type=media_type, headers=headers)
        return FileResponse(os.path.join(dist_dir, "index.html"), headers=no_cache_headers)
else:
    @app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
    async def index():
        return {
            "name": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "status": "online",
            "frontend_built": False,
        }
