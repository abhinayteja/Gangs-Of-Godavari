"""JWT authentication, RBAC role guards, self-approval protection, and HMAC verification."""

from __future__ import annotations

import hashlib
import hmac
import os
from datetime import datetime, timedelta
from typing import Callable, Dict, Optional

import jwt
from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend import config
from backend.audit import log_audit
from backend.models import Role

_bearer = HTTPBearer(auto_error=False)

_DEMO_PASS = os.getenv("DEMO_USER_PASSWORD", "demo")

DEMO_USERS: Dict[str, Dict[str, str]] = {
    "central_command": {"password": _DEMO_PASS, "role": Role.CENTRAL_COMMAND.value, "display": "Central Command Lead"},
    "central_command_2": {"password": _DEMO_PASS, "role": Role.CENTRAL_COMMAND.value, "display": "Central Command Deputy"},
    "ghat_controller": {"password": _DEMO_PASS, "role": Role.GHAT_CONTROLLER.value, "display": "Ghat Controller (Pushkar)"},
    "ghat_controller_2": {"password": _DEMO_PASS, "role": Role.GHAT_CONTROLLER.value, "display": "Ghat Controller (Gouthami)"},
    "zone_inspector": {"password": _DEMO_PASS, "role": Role.ZONE_INSPECTOR.value, "display": "Zone Inspector CI"},
    "joint_control_room": {"password": _DEMO_PASS, "role": Role.JOINT_CONTROL_ROOM.value, "display": "Joint Control Room"},
    "field_officer": {"password": _DEMO_PASS, "role": Role.FIELD_OFFICER.value, "display": "SI Ramesh Naidu (Officer A)"},
    "officer_b": {"password": _DEMO_PASS, "role": Role.FIELD_OFFICER.value, "display": "HC Lakshmi Devi (Officer B)"},
    "steward": {"password": _DEMO_PASS, "role": Role.STEWARD.value, "display": "Steward Kiran Kumar"},
    "traffic_controller": {"password": _DEMO_PASS, "role": Role.TRAFFIC_CONTROLLER.value, "display": "Traffic Control Desk"},
    "medical_controller": {"password": _DEMO_PASS, "role": Role.MEDICAL_CONTROLLER.value, "display": "Medical & River Desk"},
    "announcer": {"password": _DEMO_PASS, "role": Role.ANNOUNCER.value, "display": "PA Announcer 1"},
    "announcer_2": {"password": _DEMO_PASS, "role": Role.ANNOUNCER.value, "display": "PA Announcer 2"},
    "public_viewer": {"password": _DEMO_PASS, "role": Role.PUBLIC_VIEWER.value, "display": "Public Viewer"},
}


def authenticate_user(username: str, password: str) -> Dict[str, object]:
    user = DEMO_USERS.get(username)
    if not user or not hmac.compare_digest(user["password"], password):
        log_audit(username, "anonymous", "AUTH_LOGIN", "auth", "Invalid credentials", "FAILED_401")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    exp = datetime.utcnow() + timedelta(minutes=config.JWT_EXPIRE_MINUTES)
    payload = {
        "sub": username,
        "role": user["role"],
        "display": user["display"],
        "exp": exp,
    }
    token = jwt.encode(payload, config.JWT_SECRET, algorithm=config.JWT_ALGORITHM)
    log_audit(username, user["role"], "AUTH_LOGIN", "auth", "Login succeeded", "OK")
    return {
        "token": token,
        "username": username,
        "role": user["role"],
        "display": user["display"],
        "demo_data": True,
    }


def decode_token(token: str) -> Dict[str, str]:
    try:
        payload = jwt.decode(token, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM])
        return {
            "username": str(payload["sub"]),
            "role": str(payload["role"]),
            "display": str(payload.get("display", payload["sub"])),
        }
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired token: {exc}",
        ) from exc


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> Dict[str, str]:
    if creds is None or not creds.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token")
    return decode_token(creds.credentials)


def require_roles(*allowed: Role | str) -> Callable[[Dict[str, str]], Dict[str, str]]:
    allowed_values = {r.value if isinstance(r, Role) else str(r) for r in allowed}

    def _dependency(user: Dict[str, str] = Depends(get_current_user)) -> Dict[str, str]:
        if user["role"] not in allowed_values:
            log_audit(
                user["username"],
                user["role"],
                "AUTH_FORBIDDEN",
                ",".join(sorted(allowed_values)),
                f"Role {user['role']} denied access",
                "DENIED_403",
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user['role']}' is not authorized for this action",
            )
        return user

    return _dependency


def compute_hmac(payload_bytes: bytes) -> str:
    return hmac.new(config.HMAC_SECRET.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()


async def verify_hmac_request(
    request: Request,
    x_signature: Optional[str] = Header(default=None, alias="X-Signature"),
) -> bytes:
    raw = await request.body()
    if not x_signature:
        log_audit("sensor", "system", "HMAC_VERIFY", str(request.url.path), "Missing X-Signature", "DENIED_401")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing X-Signature header")

    expected = compute_hmac(raw)
    provided = x_signature.removeprefix("sha256=").strip()
    if not hmac.compare_digest(expected, provided):
        log_audit("sensor", "system", "HMAC_VERIFY", str(request.url.path), "Invalid X-Signature", "DENIED_403")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid X-Signature")
    return raw


def check_not_self_approval(recommender: Optional[str], approver: str, target: str) -> None:
    if recommender and recommender == approver:
        log_audit(
            approver,
            "unknown",
            "SELF_APPROVAL_BLOCKED",
            target,
            "Approver cannot approve own recommendation",
            "REJECTED_403",
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-approval is forbidden: recommender cannot approve their own recommendation",
        )
