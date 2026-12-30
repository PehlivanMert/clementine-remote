import hashlib
import hmac
import json
import os
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext

from .config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security_bearer = HTTPBearer(auto_error=False)


class TokenVersionStore:
    """Persisted server-side token version for revocation across restarts."""

    def __init__(self, state_path: str):
        self._path = Path(state_path)
        self._lock = threading.Lock()
        self._version: int = 1
        self._mtime_ns: int = -1

    def _write_version_locked(self, version: int) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self._path.with_suffix(".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, "O_NOFOLLOW", 0), 0o600)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump({"token_version": version}, fh)
                fh.flush()
                os.fsync(fh.fileno())
        except Exception:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise
        os.chmod(tmp, 0o600)
        os.replace(tmp, self._path)
        st = self._path.stat()
        self._version = version
        self._mtime_ns = st.st_mtime_ns

    def _reload_locked(self) -> int:
        try:
            st = self._path.stat()
        except FileNotFoundError:
            self._write_version_locked(1)
            return 1

        if st.st_mtime_ns == self._mtime_ns:
            return self._version

        try:
            data = json.loads(self._path.read_text(encoding="utf-8"))
            ver = int(data.get("token_version", 1))
            if ver < 1:
                ver = 1
        except Exception:
            ver = max(1, self._version)
        self._version = ver
        self._mtime_ns = st.st_mtime_ns
        return ver

    def get_version(self) -> int:
        with self._lock:
            return self._reload_locked()

    def bump(self) -> int:
        with self._lock:
            new_ver = self._reload_locked() + 1
            self._write_version_locked(new_ver)
            return new_ver


token_version_store = TokenVersionStore(settings.TOKEN_STATE_FILE)


def get_token_version() -> int:
    return token_version_store.get_version()


def revoke_all_tokens() -> int:
    return token_version_store.bump()


class LoginRateLimiter:
    """In-memory sliding window rate limiter with expired IP bucket pruning."""

    def __init__(self, max_attempts: int = 5, window_seconds: int = 60, max_buckets: int = 256):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self.max_buckets = max_buckets
        self._attempts: Dict[str, List[float]] = {}
        self._last_prune: float = time.time()

    def _prune_expired(self, now: float, force: bool = False) -> None:
        if not force and (now - self._last_prune) < self.window_seconds and len(self._attempts) <= self.max_buckets:
            return
        cutoff = now - self.window_seconds
        expired_keys = []
        for ip, timestamps in self._attempts.items():
            fresh = [t for t in timestamps if t > cutoff]
            if fresh:
                self._attempts[ip] = fresh
            else:
                expired_keys.append(ip)
        for ip in expired_keys:
            self._attempts.pop(ip, None)
        if len(self._attempts) > self.max_buckets:
            excess = len(self._attempts) - self.max_buckets
            oldest = sorted(self._attempts.items(), key=lambda kv: max(kv[1]))[:excess]
            for ip, _ in oldest:
                self._attempts.pop(ip, None)
        self._last_prune = now

    def is_rate_limited(self, ip: str) -> bool:
        now = time.time()
        self._prune_expired(now)
        cutoff = now - self.window_seconds
        attempts = [t for t in self._attempts.get(ip, []) if t > cutoff]
        if attempts:
            self._attempts[ip] = attempts
        else:
            self._attempts.pop(ip, None)
        return len(attempts) >= self.max_attempts

    def record_failed_attempt(self, ip: str) -> None:
        now = time.time()
        self._prune_expired(now)
        cutoff = now - self.window_seconds
        attempts = [t for t in self._attempts.get(ip, []) if t > cutoff]
        attempts.append(now)
        self._attempts[ip] = attempts
        if len(self._attempts) > self.max_buckets:
            self._prune_expired(now, force=True)

    def reset(self, ip: str) -> None:
        self._attempts.pop(ip, None)


login_rate_limiter = LoginRateLimiter()


def verify_password(plain_password: str, correct_password: str) -> bool:
    if not isinstance(plain_password, str) or not isinstance(correct_password, str):
        return False
    if not plain_password or not correct_password:
        return False
    if correct_password.startswith(("$2a$", "$2b$", "$2y$")):
        try:
            return pwd_context.verify(plain_password, correct_password)
        except Exception:
            return False
    return hmac.compare_digest(
        plain_password.encode("utf-8"),
        correct_password.encode("utf-8"),
    )


def _password_fingerprint() -> str:
    return hmac.new(
        settings.JWT_SECRET.encode("utf-8"),
        settings.WEB_PASSWORD.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:16]


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update(
        {
            "exp": expire,
            "iat": now,
            "jti": str(uuid.uuid4()),
            "ver": get_token_version(),
            "pw": _password_fingerprint(),
        }
    )
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
    except JWTError:
        return None
    ver = payload.get("ver")
    if not isinstance(ver, int) or isinstance(ver, bool) or ver != get_token_version():
        return None
    pw = payload.get("pw")
    if not isinstance(pw, str) or not hmac.compare_digest(pw, _password_fingerprint()):
        return None
    return payload


def verify_token_string(token: Optional[str]) -> bool:
    """Verify raw token string including signature, expiry, and server-side revocation version."""
    if not token:
        return False
    return decode_access_token(token) is not None


async def get_current_user_optional(
    request: Request,
    auth: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> bool:
    token = None
    if auth and auth.credentials:
        token = auth.credentials
    elif "token" in request.cookies:
        token = request.cookies.get("token")

    if not token:
        return False

    return verify_token_string(token)


async def require_auth(
    request: Request,
    auth: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> bool:
    is_authenticated = await get_current_user_optional(request, auth)
    if not is_authenticated:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return True
