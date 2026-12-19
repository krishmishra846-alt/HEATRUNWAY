from dataclasses import dataclass
from typing import Optional
import time
from collections import defaultdict
import jwt
from fastapi import Depends, Header, HTTPException, Request, status

from app.core.config import settings


@dataclass
class AuthUser:
    user_id: str
    role: str
    display_name: str
    is_demo: bool = False


# Fixed deterministic demo profile IDs matching our seeded demo data
DEMO_USERS = {
    "demo-resident": AuthUser(
        user_id="00000000-0000-0000-0000-000000000101",
        role="resident",
        display_name="Krish (Demo Resident)",
        is_demo=True,
    ),
    "demo-coordinator": AuthUser(
        user_id="00000000-0000-0000-0000-000000000201",
        role="coordinator",
        display_name="Alex (Demo Coordinator)",
        is_demo=True,
    ),
    "demo-volunteer": AuthUser(
        user_id="00000000-0000-0000-0000-000000000301",
        role="volunteer",
        display_name="Volunteer V-02",
        is_demo=True,
    ),
    "demo-volunteer-2": AuthUser(
        user_id="00000000-0000-0000-0000-000000000302",
        role="volunteer",
        display_name="Volunteer V-05",
        is_demo=True,
    ),
    "demo-manager": AuthUser(
        user_id="00000000-0000-0000-0000-000000000401",
        role="resource_manager",
        display_name="Sam (Resource Manager)",
        is_demo=True,
    ),
}


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    x_demo_user: Optional[str] = Header(default=None),
) -> AuthUser:
    # 1. Check Bearer JWT if provided
    if authorization and authorization.startswith("Bearer "):
        token = authorization.removeprefix("Bearer ").strip()
        if settings.demo_mode and token in DEMO_USERS:
            return DEMO_USERS[token]

        if settings.supabase_jwt_secret:
            try:
                payload = jwt.decode(
                    token,
                    settings.supabase_jwt_secret,
                    algorithms=["HS256"],
                    audience="authenticated",
                )
                sub = payload.get("sub")
                app_meta = payload.get("app_metadata", {}) or {}
                user_meta = payload.get("user_metadata", {}) or {}
                role = app_meta.get("role") or user_meta.get("role") or "resident"
                name = user_meta.get("display_name") or payload.get("email") or "User"
                if not sub:
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject")
                return AuthUser(user_id=sub, role=role, display_name=name, is_demo=False)
            except jwt.PyJWTError as exc:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired authentication token",
                ) from exc

    # 2. Explicit Demo Mode header (never allowed when DEMO_MODE=false)
    if settings.demo_mode and x_demo_user and x_demo_user in DEMO_USERS:
        return DEMO_USERS[x_demo_user]

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required",
    )


def require_roles(*allowed_roles: str):
    def _checker(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role}' is not authorized for this resource",
            )
        return user

    return _checker


# Simple in-memory sliding-window rate limiter for public/report endpoints
_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)


def rate_limit(max_requests: int = 30, window_seconds: int = 60):
    def _limiter(request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        key = f"{request.url.path}:{client_ip}"
        now = time.time()
        cutoff = now - window_seconds
        recent = [ts for ts in _RATE_BUCKETS[key] if ts > cutoff]
        if len(recent) >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait before submitting again.",
            )
        recent.append(now)
        _RATE_BUCKETS[key] = recent

    return _limiter
