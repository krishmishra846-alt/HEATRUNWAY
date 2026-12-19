from dataclasses import dataclass
from typing import Optional
import time
from collections import defaultdict
import httpx
import jwt
from fastapi import Depends, Header, HTTPException, Request, status

from app.core.config import settings


@dataclass
class AuthUser:
    user_id: str
    role: str
    display_name: str
    email: Optional[str] = None
    is_demo: bool = False


DEMO_USERS = {
    "demo-resident": AuthUser(
        user_id="00000000-0000-0000-0000-000000000101",
        role="resident",
        display_name="Krish (Demo Resident)",
        email="resident.demo@heatrunway.local",
        is_demo=True,
    ),
    "demo-coordinator": AuthUser(
        user_id="00000000-0000-0000-0000-000000000201",
        role="coordinator",
        display_name="Alex (Demo Coordinator)",
        email="coordinator.demo@heatrunway.local",
        is_demo=True,
    ),
    "demo-volunteer": AuthUser(
        user_id="00000000-0000-0000-0000-000000000301",
        role="volunteer",
        display_name="Volunteer V-02",
        email="volunteer.demo@heatrunway.local",
        is_demo=True,
    ),
    "demo-volunteer-2": AuthUser(
        user_id="00000000-0000-0000-0000-000000000302",
        role="volunteer",
        display_name="Volunteer V-05",
        email="volunteer2.demo@heatrunway.local",
        is_demo=True,
    ),
    "demo-manager": AuthUser(
        user_id="00000000-0000-0000-0000-000000000401",
        role="resource_manager",
        display_name="Sam (Resource Manager)",
        email="manager.demo@heatrunway.local",
        is_demo=True,
    ),
}


def _safe_signup_role(raw_role: Optional[str]) -> str:
    """Only 'resident' or 'volunteer' may ever be derived from user_metadata."""
    if raw_role == "volunteer":
        return "volunteer"
    return "resident"


def _verify_supabase_token(token: str) -> AuthUser:
    # 1. Fast local verification if SUPABASE_JWT_SECRET is configured
    if settings.supabase_jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
            sub = payload.get("sub")
            if not sub:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject")
            app_meta = payload.get("app_metadata", {}) or {}
            user_meta = payload.get("user_metadata", {}) or {}
            # Only trust app_metadata.role (admin-provisioned); user_metadata can only pick resident/volunteer
            role = app_meta.get("role") or _safe_signup_role(user_meta.get("account_type"))
            name = user_meta.get("full_name") or user_meta.get("display_name") or payload.get("email") or "User"
            return AuthUser(user_id=sub, role=role, display_name=name, email=payload.get("email"), is_demo=False)
        except jwt.PyJWTError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token",
            ) from exc

    # 2. Fallback to Supabase Auth /user introspection when SUPABASE_URL + SUPABASE_ANON_KEY are configured
    if settings.supabase_url and settings.supabase_anon_key:
        try:
            resp = httpx.get(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "apikey": settings.supabase_anon_key,
                },
                timeout=5.0,
            )
            if resp.status_code != 200:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")
            data = resp.json()
            sub = data.get("id")
            if not sub:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user payload")
            app_meta = data.get("app_metadata", {}) or {}
            user_meta = data.get("user_metadata", {}) or {}
            role = app_meta.get("role") or _safe_signup_role(user_meta.get("account_type"))
            name = user_meta.get("full_name") or user_meta.get("display_name") or data.get("email") or "User"
            return AuthUser(user_id=sub, role=role, display_name=name, email=data.get("email"), is_demo=False)
        except httpx.HTTPError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication service temporarily unavailable",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication verification is not configured on the server",
    )


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    x_demo_user: Optional[str] = Header(default=None),
) -> AuthUser:
    if authorization and authorization.startswith("Bearer "):
        token = authorization.removeprefix("Bearer ").strip()
        if settings.demo_mode and token in DEMO_USERS:
            return DEMO_USERS[token]
        return _verify_supabase_token(token)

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
