import json
import subprocess
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


CORS_ORIGIN_REGEX = (
    r"^(https?://(localhost|127\.0\.0\.1"
    r"|10\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)"
    r"|172\.(1[6-9]|2\d|3[01])\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)"
    r"|192\.168\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)"
    r")(:\d{1,5})?|https://(clementine|feishin)\.mertpehlivan\.co\.uk)\Z"
)

_WEAK_JWT_SECRETS = {"", "feishin-web-remote-change-me", "changeme", "secret"}


def detect_lan_ip() -> str:
    """Detect the active physical LAN IPv4 address (e.g. Wi-Fi 172.20.5.94)."""
    try:
        out = subprocess.check_output(["ip", "-j", "addr", "show"], text=True, timeout=2.0)
        interfaces = json.loads(out)
        candidates = []
        for iface in interfaces:
            ifname = iface.get("ifname", "")
            flags = iface.get("flags", [])
            if "UP" not in flags or "LOOPBACK" in flags:
                continue
            if ifname.startswith(("docker", "br-", "virbr", "veth", "tun", "tap", "wg", "Cloudflare", "tailscale")):
                continue
            for addr in iface.get("addr_info", []):
                if addr.get("family") == "inet":
                    ip = addr.get("local")
                    if ip and not ip.startswith("127."):
                        priority = 2 if ifname.startswith(("wl", "wlan", "wifi")) else (1 if ifname.startswith(("en", "eth")) else 0)
                        candidates.append((priority, ip, ifname))
        if candidates:
            candidates.sort(key=lambda x: x[0], reverse=True)
            return candidates[0][1]
    except Exception:
        pass

    try:
        out = subprocess.check_output(["ip", "route", "show", "default"], text=True, timeout=2.0)
        for line in out.splitlines():
            parts = line.split()
            if "src" in parts:
                src_idx = parts.index("src")
                if src_idx + 1 < len(parts):
                    cand = parts[src_idx + 1]
                    if not cand.startswith("172.16.0."):
                        return cand
    except Exception:
        pass

    return "172.20.5.94"


DETECTED_LAN_IP = detect_lan_ip()


class Settings(BaseSettings):
    PROJECT_NAME: str = "Feishin Web Remote"
    VERSION: str = "2.0.0"

    # Feishin WebSocket Remote Control Server (Settings -> Window -> Remote)
    FEISHIN_HOST: str = "127.0.0.1"
    FEISHIN_PORT: int = 4333
    FEISHIN_USERNAME: str = ""
    FEISHIN_PASSWORD: str = ""
    FEISHIN_VERSION: str = "1.17.0"

    # Web Remote Server
    SERVER_HOST: str = "0.0.0.0"
    SERVER_PORT: int = 8000
    LAN_IP: str = DETECTED_LAN_IP
    PUBLIC_URL: str = "https://clementine.mertpehlivan.co.uk"

    # Web Security & Authentication (no hardcoded fallbacks; fail closed if unset)
    WEB_PASSWORD: str = ""
    JWT_SECRET: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 30  # 30 days
    TOKEN_STATE_FILE: str = "/home/mert/clementine-web-remote/.auth_state.json"

    # Storage & Paths
    MUSIC_DIR: str = "/home/mert/Müzik"
    ARTWORK_CACHE_DIR: str = "/tmp/feishin_art_cache"
    FRONTEND_DIST_DIR: str = "/home/mert/clementine-web-remote/frontend/dist"

    # Never auto-open desktop browser when Feishin runs
    AUTO_OPEN_BROWSER: bool = False
    BROWSER_APP_MODE: bool = False

    CORS_ORIGIN_REGEX: str = CORS_ORIGIN_REGEX
    CORS_ORIGINS: List[str] = [
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://clementine.mertpehlivan.co.uk",
        "https://feishin.mertpehlivan.co.uk",
        f"http://{DETECTED_LAN_IP}:8000",
        f"http://{DETECTED_LAN_IP}:5173",
    ]

    model_config = SettingsConfigDict(
        env_file="/home/mert/clementine-web-remote/.env",
        extra="ignore",
    )

    def validate_required_secrets(self) -> None:
        if not self.WEB_PASSWORD or not self.WEB_PASSWORD.strip():
            raise RuntimeError("WEB_PASSWORD must be configured in environment or .env")
        jwt_val = (self.JWT_SECRET or "").strip()
        if jwt_val in _WEAK_JWT_SECRETS or len(jwt_val) < 32:
            raise RuntimeError("JWT_SECRET must be configured with a strong secret (>=32 chars)")


settings = Settings()
settings.validate_required_secrets()
