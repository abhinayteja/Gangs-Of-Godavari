"""FastAPI entrypoint for DRISHTI Crowd Safety Command Platform."""

from __future__ import annotations

import argparse
import asyncio
import json
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, List, Optional, Set

import httpx
import uvicorn
from fastapi import Depends, FastAPI, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend import config, pa, public_gateway, river, simulator, traffic
from backend.audit import init_db, log_audit, query_audit
from backend.auth import authenticate_user, get_current_user, require_roles, verify_hmac_request
from backend.engine import (
    ack_engine,
    approve_engine,
    confirm_engine,
    process_ghat_update,
    reject_engine,
    tick_engine,
    trigger_engine,
)
from backend.models import (
    EngineActionRequest,
    EnvironmentUpdateRequest,
    FacilityAlertRequest,
    GhatUpdateRequest,
    HospitalUpdateRequest,
    IncidentCreateRequest,
    LoginRequest,
    PAApproveRequest,
    PABroadcastRequest,
    PADraftRequest,
    PublicClarifyRequest,
    ReunificationRequest,
    Role,
    ShuttleHoldRequest,
    TrafficUpdateRequest,
)
from backend.state import reset_state, state

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data")
PUBLIC_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public-site")
_ws_clients: Set[WebSocket] = set()


def _load_json(filename: str) -> Dict[str, Any]:
    path = os.path.join(DATA_DIR, filename)
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def _serialize_state() -> Dict[str, Any]:
    tick_engine(state)
    with state.lock:
        return {
            "ghats": {k: v.model_dump(mode="json") for k, v in state.ghats.items()},
            "zones": {k: v.model_dump(mode="json") for k, v in state.zones.items()},
            "officers": [o.model_dump(mode="json") for o in state.officers],
            "roads": {k: v.model_dump(mode="json") for k, v in state.roads.items()},
            "shuttles": state.shuttles,
            "signboards": state.signboards,
            "incidents": state.incidents,
            "teams": state.teams,
            "hospitals": state.hospitals,
            "environment": state.environment,
            "facility_alerts": state.facility_alerts,
            "reunifications": state.reunifications,
            "pa_drafts": state.pa_drafts,
            "pa_broadcasts": state.pa_broadcasts,
            "active_scenario": state.active_scenario,
            "flags": {
                "network_down": state.network_down,
                "power_ups_mode": state.power_ups_mode,
                "camera_down": state.camera_down,
                "officer_down_sim": state.officer_down_sim,
                "standby_mode": state.standby_mode,
            },
            "engine": state.engine.model_dump(mode="json"),
            "last_user_site_push": state.last_user_site_push,
            "demo_data": True,
        }


def _schedule_user_site_push(actor: str = "system", role: str = "system") -> None:
    if not config.USER_SITE_SYNC_URL:
        return
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(public_gateway.push_to_user_website(state, actor=actor, role=role))
    except RuntimeError:
        pass


async def _broadcast_ws() -> None:
    if not _ws_clients:
        return
    payload = json.dumps(_serialize_state(), default=str)
    stale: List[WebSocket] = []
    for ws in list(_ws_clients):
        try:
            await ws.send_text(payload)
        except Exception:
            stale.append(ws)
    for ws in stale:
        _ws_clients.discard(ws)


async def _background_loop() -> None:
    while True:
        try:
            tick_engine(state)
            await _broadcast_ws()
            if state.standby_mode and config.STANDBY_PRIMARY_URL:
                async with httpx.AsyncClient(timeout=1.5) as client:
                    resp = await client.get(f"{config.STANDBY_PRIMARY_URL.rstrip('/')}/api/state")
                    if resp.status_code == 200:
                        state.last_standby_sync = asyncio.get_event_loop().time()
        except Exception:
            pass
        await asyncio.sleep(1.0)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    task = asyncio.create_task(_background_loop())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(
    title="DRISHTI - Godavari Pushkaralu 2027 Crowd Safety Command Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

if os.path.isdir(PUBLIC_DIR):
    app.mount("/public", StaticFiles(directory=PUBLIC_DIR, html=True), name="public-site")


@app.get("/api/health")
def health() -> Dict[str, Any]:
    return {"status": "ok", "standby_mode": state.standby_mode, "demo_data": True}


@app.post("/api/auth/login")
def login(req: LoginRequest) -> Dict[str, Any]:
    return authenticate_user(req.username, req.password)


@app.get("/api/state")
def get_state() -> Dict[str, Any]:
    return _serialize_state()


@app.get("/api/geo")
def get_geo() -> Dict[str, Any]:
    return {
        "ghats": _load_json("ghats.geojson"),
        "roads": _load_json("roads.geojson"),
        "facilities": _load_json("facilities.geojson"),
        "demo_data": True,
    }


@app.get("/api/templates")
def get_templates() -> Dict[str, Any]:
    return {
        "messages": _load_json("messages.json"),
        "arrivals": _load_json("arrivals.json"),
        "demo_data": True,
    }


@app.get("/api/audit")
def get_audit(action: Optional[str] = None, limit: int = 200) -> Dict[str, Any]:
    return {"logs": query_audit(action=action, limit=limit), "demo_data": True}


@app.post("/api/ghat-update")
async def ghat_update(raw_body: bytes = Depends(verify_hmac_request)) -> Dict[str, Any]:
    payload = GhatUpdateRequest.model_validate_json(raw_body)
    res = process_ghat_update(state, payload, actor="sensor_hmac")
    await _broadcast_ws()
    return res


@app.post("/api/field/manual-count")
async def field_manual_count(
    payload: GhatUpdateRequest,
    user: Dict[str, str] = Depends(
        require_roles(Role.FIELD_OFFICER, Role.STEWARD, Role.ZONE_INSPECTOR, Role.CENTRAL_COMMAND)
    ),
) -> Dict[str, Any]:
    payload.source = "MANUAL"
    res = process_ghat_update(state, payload, actor=user["username"])
    await _broadcast_ws()
    return res


@app.get("/api/engine/state")
def get_engine_state() -> Dict[str, Any]:
    snap = tick_engine(state)
    return snap.model_dump(mode="json")


@app.post("/api/engine/trigger")
async def api_engine_trigger(
    body: Optional[EngineActionRequest] = None,
    user: Dict[str, str] = Depends(
        require_roles(Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.ZONE_INSPECTOR, Role.JOINT_CONTROL_ROOM)
    ),
) -> Dict[str, Any]:
    snap = trigger_engine(state, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return snap.model_dump(mode="json")


@app.post("/api/engine/approve")
async def api_engine_approve(
    body: Optional[EngineActionRequest] = None,
    user: Dict[str, str] = Depends(
        require_roles(Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.ZONE_INSPECTOR, Role.JOINT_CONTROL_ROOM)
    ),
) -> Dict[str, Any]:
    snap = approve_engine(
        state,
        actor=user["username"],
        role=user["role"],
        custom_instruction=body.custom_instruction if body else None,
        target_exit=body.target_exit if body else None,
    )
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return snap.model_dump(mode="json")


@app.post("/api/engine/reject")
async def api_engine_reject(
    body: Optional[EngineActionRequest] = None,
    user: Dict[str, str] = Depends(
        require_roles(Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.ZONE_INSPECTOR, Role.JOINT_CONTROL_ROOM)
    ),
) -> Dict[str, Any]:
    snap = reject_engine(state, actor=user["username"], role=user["role"], note=body.note if body else "")
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return snap.model_dump(mode="json")


@app.post("/api/engine/ack")
async def api_engine_ack(
    user: Dict[str, str] = Depends(require_roles(Role.FIELD_OFFICER, Role.STEWARD, Role.ZONE_INSPECTOR)),
) -> Dict[str, Any]:
    snap = ack_engine(state, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return snap.model_dump(mode="json")


@app.post("/api/engine/confirm")
async def api_engine_confirm(
    user: Dict[str, str] = Depends(require_roles(Role.FIELD_OFFICER, Role.STEWARD, Role.ZONE_INSPECTOR)),
) -> Dict[str, Any]:
    snap = confirm_engine(state, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return snap.model_dump(mode="json")


@app.post("/api/simulate/scenario/{name}")
async def api_sim_scenario(name: str, fast: bool = False) -> Dict[str, Any]:
    res = await simulator.run_scenario(state, name, fast=fast)
    await _broadcast_ws()
    _schedule_user_site_push("simulator", "system")
    return res


@app.post("/api/simulate/reset")
async def api_sim_reset() -> Dict[str, Any]:
    reset_state()
    log_audit("simulator", "system", "SIMULATE_RESET", "all", "State reset to normal GREEN", "OK")
    await _broadcast_ws()
    _schedule_user_site_push("simulator", "system")
    return {"reset": True, "demo_data": True}


@app.post("/api/simulate/fail/{kind}")
async def api_sim_fail(kind: str) -> Dict[str, Any]:
    res = simulator.inject_failure(state, kind)
    await _broadcast_ws()
    return res


@app.post("/api/simulate/recover/{kind}")
async def api_sim_recover(kind: str) -> Dict[str, Any]:
    res = simulator.clear_failure(state, kind)
    await _broadcast_ws()
    return res


@app.get("/api/traffic")
def api_get_traffic() -> Dict[str, Any]:
    return traffic.get_traffic_snapshot(state)


@app.post("/api/traffic")
async def api_post_traffic(
    req: TrafficUpdateRequest,
    user: Dict[str, str] = Depends(require_roles(Role.TRAFFIC_CONTROLLER, Role.CENTRAL_COMMAND, Role.JOINT_CONTROL_ROOM)),
) -> Dict[str, Any]:
    res = traffic.update_traffic_road(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return res


@app.post("/api/shuttles/hold")
async def api_hold_shuttles(
    req: ShuttleHoldRequest,
    user: Dict[str, str] = Depends(
        require_roles(Role.TRAFFIC_CONTROLLER, Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.JOINT_CONTROL_ROOM)
    ),
) -> Dict[str, Any]:
    res = traffic.hold_shuttles(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return res


@app.get("/api/signboards")
def api_get_signboards() -> Dict[str, Any]:
    return traffic.get_signboards_snapshot(state)


@app.get("/api/signboards/{sb_id}")
def api_get_signboard(sb_id: str) -> Dict[str, Any]:
    return traffic.get_signboard_by_id(state, sb_id)


@app.post("/api/incidents")
async def api_create_incident(
    req: IncidentCreateRequest,
    user: Dict[str, str] = Depends(
        require_roles(Role.MEDICAL_CONTROLLER, Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.FIELD_OFFICER, Role.JOINT_CONTROL_ROOM)
    ),
) -> Dict[str, Any]:
    res = river.create_incident(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.post("/api/incidents/{incident_id}/advance")
async def api_advance_incident(
    incident_id: str,
    user: Dict[str, str] = Depends(require_roles(Role.MEDICAL_CONTROLLER, Role.CENTRAL_COMMAND, Role.JOINT_CONTROL_ROOM)),
) -> Dict[str, Any]:
    res = river.advance_incident(state, incident_id, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.get("/api/teams")
def api_get_teams() -> Dict[str, Any]:
    with state.lock:
        return {"teams": state.teams, "demo_data": True}


@app.get("/api/hospitals")
def api_get_hospitals() -> Dict[str, Any]:
    with state.lock:
        return {"hospitals": state.hospitals, "demo_data": True}


@app.post("/api/hospitals/status")
async def api_update_hospital_status(
    req: HospitalUpdateRequest,
    user: Dict[str, str] = Depends(require_roles(Role.MEDICAL_CONTROLLER)),
) -> Dict[str, Any]:
    res = river.update_hospital_status(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.post("/api/environment")
async def api_environment(
    req: EnvironmentUpdateRequest,
    user: Dict[str, str] = Depends(require_roles(Role.CENTRAL_COMMAND, Role.MEDICAL_CONTROLLER, Role.JOINT_CONTROL_ROOM)),
) -> Dict[str, Any]:
    res = river.update_environment(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return res


@app.post("/api/reunification")
async def api_reunification(
    req: ReunificationRequest,
    user: Dict[str, str] = Depends(get_current_user),
) -> Dict[str, Any]:
    res = river.create_reunification(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.post("/api/facility-alert")
async def api_facility_alert(
    req: FacilityAlertRequest,
    user: Dict[str, str] = Depends(
        require_roles(Role.FIELD_OFFICER, Role.STEWARD, Role.GHAT_CONTROLLER, Role.CENTRAL_COMMAND)
    ),
) -> Dict[str, Any]:
    res = river.create_facility_alert(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.get("/api/pa/drafts")
def api_get_pa_drafts() -> Dict[str, Any]:
    with state.lock:
        return {"drafts": state.pa_drafts, "broadcasts": state.pa_broadcasts, "demo_data": True}


@app.post("/api/pa/drafts")
async def api_create_pa_draft(
    req: PADraftRequest,
    user: Dict[str, str] = Depends(require_roles(Role.ANNOUNCER, Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.JOINT_CONTROL_ROOM)),
) -> Dict[str, Any]:
    res = pa.create_draft(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.post("/api/pa/approve")
async def api_approve_pa(
    req: PAApproveRequest,
    user: Dict[str, str] = Depends(require_roles(Role.ANNOUNCER, Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.JOINT_CONTROL_ROOM)),
) -> Dict[str, Any]:
    res = pa.approve_draft(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.post("/api/pa/broadcast")
async def api_broadcast_pa(
    req: PABroadcastRequest,
    user: Dict[str, str] = Depends(require_roles(Role.ANNOUNCER, Role.CENTRAL_COMMAND, Role.GHAT_CONTROLLER, Role.JOINT_CONTROL_ROOM)),
) -> Dict[str, Any]:
    res = pa.broadcast_draft(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return res


@app.post("/api/admin/push-to-user-site")
async def api_admin_push_to_user_site(
    user: Dict[str, str] = Depends(
        require_roles(
            Role.CENTRAL_COMMAND,
            Role.GHAT_CONTROLLER,
            Role.ZONE_INSPECTOR,
            Role.JOINT_CONTROL_ROOM,
            Role.ANNOUNCER,
        )
    ),
) -> Dict[str, Any]:
    res = await public_gateway.push_to_user_website(state, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    return res


@app.get("/api/public/iccc-feed")
def api_public_iccc_feed(request: Request, response: Response) -> Dict[str, Any]:
    public_gateway.enforce_rate_limit(request)
    response.headers["Cache-Control"] = "no-store"
    return public_gateway.build_user_website_payload(state)


@app.post("/api/public/pilgrim-sos")
async def api_public_pilgrim_sos(
    request: Request,
    req: IncidentCreateRequest,
) -> Dict[str, Any]:
    public_gateway.enforce_rate_limit(request)
    res = river.create_incident(state, req, actor="user_website_sos", role="public_viewer")
    await _broadcast_ws()
    return res


@app.post("/api/public/pilgrim-lost-found")
async def api_public_pilgrim_lf(
    request: Request,
    req: ReunificationRequest,
) -> Dict[str, Any]:
    public_gateway.enforce_rate_limit(request)
    res = river.create_reunification(state, req, actor="user_website_lf", role="public_viewer")
    await _broadcast_ws()
    return res


@app.get("/api/public/ghats")
def api_public_ghats(request: Request, response: Response) -> Dict[str, Any]:
    public_gateway.enforce_rate_limit(request)
    response.headers["Cache-Control"] = "max-age=5"
    return public_gateway.get_public_ghats(state)


@app.get("/api/public/alerts")
def api_public_alerts(request: Request, response: Response) -> Dict[str, Any]:
    public_gateway.enforce_rate_limit(request)
    response.headers["Cache-Control"] = "max-age=5"
    return public_gateway.get_public_alerts(state)


@app.post("/api/public/clarify")
async def api_public_clarify(
    req: PublicClarifyRequest,
    user: Dict[str, str] = Depends(require_roles(Role.ANNOUNCER, Role.CENTRAL_COMMAND, Role.JOINT_CONTROL_ROOM)),
) -> Dict[str, Any]:
    res = public_gateway.post_clarification(state, req, actor=user["username"], role=user["role"])
    await _broadcast_ws()
    _schedule_user_site_push(user["username"], user["role"])
    return res


@app.websocket("/ws/live")
async def websocket_live(websocket: WebSocket) -> None:
    await websocket.accept()
    _ws_clients.add(websocket)
    try:
        await websocket.send_text(json.dumps(_serialize_state(), default=str))
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        _ws_clients.discard(websocket)
    except Exception:
        _ws_clients.discard(websocket)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="DRISHTI Backend Server")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--standby", action="store_true", help="Run as hot standby mirroring primary")
    args = parser.parse_args()
    state.standby_mode = args.standby
    uvicorn.run("backend.main:app", host="0.0.0.0", port=args.port, reload=False)
