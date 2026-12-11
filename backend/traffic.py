"""Traffic, shuttle holding, and signboard services."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict

from fastapi import HTTPException

from backend.audit import log_audit
from backend.models import ShuttleHoldRequest, TrafficUpdateRequest
from backend.state import AppState


def get_traffic_snapshot(app_state: AppState) -> Dict[str, Any]:
    with app_state.lock:
        return {
            "roads": [r.model_dump() for r in app_state.roads.values()],
            "shuttles": app_state.shuttles,
            "demo_data": True,
        }


def update_traffic_road(app_state: AppState, req: TrafficUpdateRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        road = app_state.roads.get(req.road_id)
        if not road:
            raise HTTPException(status_code=404, detail=f"Unknown road_id '{req.road_id}'")
        road.status = req.status
        road.one_way_clear = req.one_way_clear
        if req.corridor_active is not None:
            road.corridor_active = req.corridor_active
        log_audit(actor, role, "TRAFFIC_UPDATE", req.road_id, req.model_dump(), "OK")
        return {"road": road.model_dump(), "demo_data": True}


def hold_shuttles(app_state: AppState, req: ShuttleHoldRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        shuttle = app_state.shuttles.get(req.ghat_id)
        if not shuttle:
            raise HTTPException(status_code=404, detail=f"Unknown ghat_id '{req.ghat_id}'")
        shuttle["held"] = True
        shuttle["hold_minutes"] = req.minutes
        shuttle["updated_at"] = datetime.utcnow().isoformat()
        log_audit(actor, role, "SHUTTLE_HOLD", req.ghat_id, {"minutes": req.minutes}, "OK")
        return {"ghat_id": req.ghat_id, "shuttle": shuttle, "demo_data": True}


def get_signboards_snapshot(app_state: AppState) -> Dict[str, Any]:
    with app_state.lock:
        return {"signboards": list(app_state.signboards.values()), "demo_data": True}


def get_signboard_by_id(app_state: AppState, sb_id: str) -> Dict[str, Any]:
    with app_state.lock:
        sb = app_state.signboards.get(sb_id)
        if not sb:
            raise HTTPException(status_code=404, detail=f"Unknown signboard '{sb_id}'")
        return {**sb, "demo_data": True}
