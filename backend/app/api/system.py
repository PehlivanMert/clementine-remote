from fastapi import APIRouter, Depends

from ..adapters.feishin.client import feishin_client
from ..config import settings
from ..security import get_current_user_optional

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/info")
async def system_info(is_authenticated: bool = Depends(get_current_user_optional)):
    if not is_authenticated:
        return {"online": True}
    return {
        "online": True,
        "server_name": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "lan_ip": settings.LAN_IP,
        "server_port": settings.SERVER_PORT,
        "iphone_url": f"http://{settings.LAN_IP}:{settings.SERVER_PORT}",
        "public_url": settings.PUBLIC_URL,
        "feishin_connected": feishin_client.status.feishin_connected,
        "feishin_version": feishin_client.status.feishin_version,
        "feishin_port": settings.FEISHIN_PORT,
        "auto_open_browser": settings.AUTO_OPEN_BROWSER,
        "radio_active": feishin_client.status.radio_active,
        "queue_count": len(feishin_client.queue_state.items),
        "playlists_count": feishin_client.playlists_count,
        "albums_count": feishin_client.albums_count,
        "tracks_count": feishin_client.tracks_count,
        "accent_color": feishin_client.status.accent_color,
    }
