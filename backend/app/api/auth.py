import ipaddress

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel

from ..config import settings
from ..security import (
    create_access_token,
    get_current_user_optional,
    login_rate_limiter,
    revoke_all_tokens,
    verify_password,
)
from ..websocket.manager import manager

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    password: str


class LoginResponse(BaseModel):
    status: str
    token: str


def _get_client_ip(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    if peer in ("127.0.0.1", "::1"):
        cf_ip = (request.headers.get("cf-connecting-ip") or "").strip()
        if cf_ip:
            try:
                return str(ipaddress.ip_address(cf_ip))
            except ValueError:
                pass
    return peer


def _is_https_request(request: Request) -> bool:
    if request.url.scheme == "https":
        return True
    proto = (request.headers.get("x-forwarded-proto") or "").split(",")[0].strip().lower()
    return proto == "https"


@router.post("/login", response_model=LoginResponse)
async def login(req: LoginRequest, request: Request, response: Response):
    client_ip = _get_client_ip(request)

    if login_rate_limiter.is_rate_limited(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please wait 60 seconds before trying again.",
            headers={"Retry-After": "60"},
        )

    if not verify_password(req.password, settings.WEB_PASSWORD):
        login_rate_limiter.record_failed_attempt(client_ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect password",
        )

    login_rate_limiter.reset(client_ip)

    token = create_access_token({"sub": "remote_user"})
    response.set_cookie(
        key="token",
        value=token,
        httponly=True,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        samesite="lax",
        secure=_is_https_request(request),
        path="/",
    )
    return LoginResponse(status="authenticated", token=token)


@router.get("/status")
async def auth_status(is_authenticated: bool = Depends(get_current_user_optional)):
    return {"authenticated": is_authenticated}


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    is_authenticated: bool = Depends(get_current_user_optional),
):
    revoked = False
    if is_authenticated:
        revoke_all_tokens()
        await manager.disconnect_all(code=status.WS_1008_POLICY_VIOLATION)
        revoked = True
    response.delete_cookie(
        key="token",
        path="/",
        httponly=True,
        samesite="lax",
        secure=_is_https_request(request),
    )
    return {"status": "logged_out", "revoked": revoked}
