"""Public gateway: strict field whitelist, rate limiting (60/min/IP), cache headers, corrections."""

from __future__ import annotations

import hashlib
import hmac
import json
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime
from typing import Any, Deque, Dict, List, Optional

import httpx
from fastapi import HTTPException, Request, status

from backend import config
from backend.audit import log_audit
from backend.models import PublicClarifyRequest
from backend.state import AppState

PUBLIC_GHAT_WHITELIST = (
    "ghat_id",
    "name_en",
    "name_te",
    "name_hi",
    "status",
    "color",
    "estimated_wait_mins",
    "diversion_note_en",
    "diversion_note_te",
    "diversion_note_hi",
    "updated_at",
    "demo_data",
    "last_known_status",
)

_rate_lock = threading.Lock()
_ip_hits: Dict[str, Deque[float]] = defaultdict(deque)


def reset_rate_limits() -> None:
    with _rate_lock:
        _ip_hits.clear()


def enforce_rate_limit(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    cutoff = now - 60.0
    with _rate_lock:
        dq = _ip_hits[ip]
        while dq and dq[0] < cutoff:
            dq.popleft()
        if len(dq) >= config.PUBLIC_RATE_LIMIT_PER_MIN:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Public API rate limit exceeded (60 requests/min/IP)",
            )
        dq.append(now)


def get_public_ghats(app_state: AppState) -> Dict[str, Any]:
    with app_state.lock:
        items: List[Dict[str, Any]] = []
        for g in app_state.ghats.values():
            raw = {
                "ghat_id": g.ghat_id,
                "name_en": g.name_en,
                "name_te": g.name_te,
                "name_hi": g.name_hi,
                "status": g.status.value,
                "color": g.status.value,
                "estimated_wait_mins": g.estimated_wait_mins,
                "diversion_note_en": g.diversion_note_en,
                "diversion_note_te": g.diversion_note_te,
                "diversion_note_hi": g.diversion_note_hi,
                "updated_at": g.updated_at.isoformat(),
                "demo_data": True,
                "last_known_status": f"{g.status.value} at {g.updated_at.strftime('%H:%M:%S')}",
            }
            # Enforce strict whitelist
            items.append({k: raw[k] for k in PUBLIC_GHAT_WHITELIST})

        return {
            "ghats": items,
            "cached_mode": app_state.network_down,
            "updated_at": datetime.utcnow().isoformat(),
            "demo_data": True,
        }


def get_public_alerts(app_state: AppState) -> Dict[str, Any]:
    with app_state.lock:
        visible = [
            {
                "alert_id": a["alert_id"],
                "ghat_id": a.get("ghat_id", ""),
                "title_en": a["title_en"],
                "title_te": a["title_te"],
                "title_hi": a["title_hi"],
                "message_en": a["message_en"],
                "message_te": a["message_te"],
                "message_hi": a["message_hi"],
                "severity": a["severity"],
                "updated_at": a["updated_at"],
                "demo_data": True,
            }
            for a in app_state.public_alerts
            if a.get("approved") and not a.get("replaced_by") and not a.get("expired")
        ]
        return {"alerts": visible, "demo_data": True}


def post_clarification(
    app_state: AppState,
    req: PublicClarifyRequest,
    actor: str,
    role: str,
) -> Dict[str, Any]:
    with app_state.lock:
        new_id = f"pub_{uuid.uuid4().hex[:6]}"
        if req.replaces_alert_id:
            for a in app_state.public_alerts:
                if a["alert_id"] == req.replaces_alert_id:
                    a["replaced_by"] = new_id
        else:
            # Also replace most recent active alert if caller didn't pass an id when issuing a correction
            for a in app_state.public_alerts:
                if a.get("approved") and not a.get("replaced_by"):
                    a["replaced_by"] = new_id
                    break

        entry = {
            "alert_id": new_id,
            "ghat_id": "all",
            "title_en": req.title_en,
            "title_te": req.title_te,
            "title_hi": req.title_hi,
            "message_en": req.message_en,
            "message_te": req.message_te,
            "message_hi": req.message_hi,
            "severity": req.severity,
            "approved": True,
            "replaced_by": None,
            "updated_at": datetime.utcnow().isoformat(),
        }
        app_state.public_alerts.insert(0, entry)
        log_audit(actor, role, "PUBLIC_CLARIFY", new_id, {"replaces": req.replaces_alert_id}, "OK")
        return {"alert": entry, "demo_data": True}


# Mapping between Main Panel ghat IDs and static_page (373-ghat portal) numeric IDs
MAIN_TO_USER_GHAT_MAP: Dict[str, int] = {
    "ghat3": 1,   # Pushkar Ghat (Main)
    "ghat5": 2,   # Markandeya Swamy Ghat
    "ghat2": 3,   # Saraswati Ghat
    "ghat4": 4,   # Gautami Ghat
    "ghat1": 12,  # Kotilingala Main Ghat
}


def _map_status_for_user_site(status_val: str, load_pct: float) -> str:
    if status_val == "RED" or load_pct >= 85.0:
        return "RED"
    if status_val == "ORANGE" or load_pct >= 70.0:
        return "ORANGE"
    if load_pct >= 55.0:
        return "YELLOW"
    return "GREEN"


def build_user_website_payload(app_state: AppState) -> Dict[str, Any]:
    """Build strictly whitelisted, calculated telemetry payload for the separate User Website."""
    with app_state.lock:
        now_iso = datetime.utcnow().isoformat() + "Z"
        env = app_state.environment
        river_level = float(env.get("river_level", 11.4))
        water_depth_m = round(max(0.8, river_level - 10.0), 2)
        water_danger = float(env.get("river_danger_level", 14.5))
        water_safety = (
            f"Caution ({river_level:.1f}m / {water_danger:.1f}m flood mark)"
            if river_level >= water_danger - 1.0
            else f"Safe ({water_depth_m:.2f}m bathing depth, IoT buoys active)"
        )

        eng = app_state.engine
        suggested_main_id: Optional[str] = None
        distance_m = 300
        if eng.chosen_option == "DIVERT_GHAT4":
            suggested_main_id = "ghat4"
            distance_m = 300
        elif eng.chosen_option == "DIVERT_GHAT5":
            suggested_main_id = "ghat5"
            distance_m = 450
        elif eng.chosen_option == "BUFFER_HOLD":
            suggested_main_id = "ghat5"
            distance_m = 450

        suggested_user_id = MAIN_TO_USER_GHAT_MAP.get(suggested_main_id) if suggested_main_id else None

        ghat_updates: List[Dict[str, Any]] = []
        for main_id, user_id in MAIN_TO_USER_GHAT_MAP.items():
            g = app_state.ghats.get(main_id)
            if not g:
                continue
            mapped_status = _map_status_for_user_site(g.status.value, g.load_pct)
            ghat_updates.append(
                {
                    "ghat_id": user_id,
                    "main_ghat_id": main_id,
                    "name": g.name_en,
                    "occupancy_pct": round(min(100.0, g.load_pct)),
                    "current_count": g.current_count,
                    "status": mapped_status,
                    "wait_time_min": g.estimated_wait_mins,
                    "water_level": water_depth_m,
                    "is_closed": False,
                    "suggested_ghat_id": suggested_user_id if main_id == eng.target_ghat_id else None,
                    "diversion_note_en": g.diversion_note_en,
                    "diversion_note_te": g.diversion_note_te,
                    "diversion_note_hi": g.diversion_note_hi,
                    "last_updated": g.updated_at.isoformat() + "Z",
                }
            )

        # Build calculated featured rebalance when target ghat is ORANGE/RED or diversion active
        target_g = app_state.ghats.get(eng.target_ghat_id)
        alt_g = app_state.ghats.get(suggested_main_id) if suggested_main_id else app_state.ghats.get("ghat4")
        featured_rebalance = None
        if target_g and alt_g and (target_g.status.value in ("ORANGE", "RED") or suggested_main_id is not None):
            featured_rebalance = {
                "crowded_ghat_id": MAIN_TO_USER_GHAT_MAP.get(target_g.ghat_id, 1),
                "crowded_ghat_name": target_g.name_en,
                "crowded_pct": round(min(100.0, target_g.load_pct)),
                "crowded_wait_min": target_g.estimated_wait_mins,
                "suggested_ghat_id": MAIN_TO_USER_GHAT_MAP.get(alt_g.ghat_id, 4),
                "suggested_ghat_name": alt_g.name_en,
                "suggested_pct": round(min(100.0, alt_g.load_pct)),
                "distance_m": distance_m,
            }

        road_updates = []
        for idx, r in enumerate(app_state.roads.values(), start=1):
            r_status = "CLOSED" if r.status.value == "RED" else ("SLOW" if r.status.value == "ORANGE" or not r.one_way_clear else "OPEN")
            divert_msg = (
                "Approach saturated — shuttle hold active; proceed via Gouthami Corridor."
                if r_status != "OPEN"
                else "Clear traffic flow maintained by Command Traffic Grid."
            )
            road_updates.append(
                {
                    "id": idx,
                    "road_id": r.road_id,
                    "road_name": r.name,
                    "status": r_status,
                    "message": divert_msg,
                    "divert_to": "Gouthami Ghat (Ghat 4) / Markandeya Ring",
                    "updated_at": now_iso,
                }
            )

        advisories = [
            {
                "alert_id": a["alert_id"],
                "title_en": a["title_en"],
                "title_te": a["title_te"],
                "title_hi": a["title_hi"],
                "message_en": a["message_en"],
                "message_te": a["message_te"],
                "message_hi": a["message_hi"],
                "severity": a["severity"],
                "updated_at": a["updated_at"],
            }
            for a in app_state.public_alerts
            if a.get("approved") and not a.get("replaced_by") and not a.get("expired")
        ][:5]

        return {
            "source": "DRISHTI_MAIN_PANEL",
            "synced_at": now_iso,
            "engine_stage": eng.stage.value,
            "chosen_option": eng.chosen_option,
            "water_safety_status": water_safety,
            "heat_index": env.get("heat_index", 34.5),
            "ghats": ghat_updates,
            "featured_rebalance": featured_rebalance,
            "traffic_updates": road_updates,
            "advisories": advisories,
            "shuttles_held_ghat3": bool(app_state.shuttles.get("ghat3", {}).get("held", False)),
            "demo_data": True,
        }


async def push_to_user_website(
    app_state: AppState,
    actor: str = "system",
    role: str = "system",
    target_url: Optional[str] = None,
) -> Dict[str, Any]:
    """Push calculated public payload to the separate User Website via HMAC-signed POST."""
    url = (target_url or config.USER_SITE_SYNC_URL or "").strip()
    payload = build_user_website_payload(app_state)
    raw = json.dumps(payload).encode("utf-8")
    sig = hmac.new(config.HMAC_SECRET.encode("utf-8"), raw, hashlib.sha256).hexdigest()

    result_status = "SKIPPED"
    error_msg: Optional[str] = None

    if url:
        try:
            async with httpx.AsyncClient(timeout=2.5) as client:
                resp = await client.post(
                    url,
                    content=raw,
                    headers={"Content-Type": "application/json", "X-Signature": sig},
                )
                if resp.status_code < 400:
                    result_status = "DELIVERED"
                else:
                    result_status = f"HTTP_{resp.status_code}"
                    error_msg = resp.text[:160]
        except Exception as exc:
            result_status = "UNREACHABLE"
            error_msg = str(exc)[:160]

    pushed_at = datetime.utcnow().isoformat() + "Z"
    with app_state.lock:
        app_state.last_user_site_push = {
            "status": result_status,
            "pushed_at": pushed_at,
            "target": url,
            "pushed_by": actor,
            "error": error_msg,
        }

    log_audit(
        actor,
        role,
        "PUSH_TO_USER_WEBSITE",
        url or "none",
        {"status": result_status, "ghats_count": len(payload["ghats"]), "advisories": len(payload["advisories"]), "error": error_msg},
        "OK" if result_status == "DELIVERED" else result_status,
    )
    return {
        "ok": result_status == "DELIVERED",
        "push": app_state.last_user_site_push,
        "payload_summary": {
            "ghats_updated": len(payload["ghats"]),
            "advisories": len(payload["advisories"]),
            "engine_stage": payload["engine_stage"],
        },
        "demo_data": True,
    }
