"""Scenario simulator and failure injection engine for DRISHTI."""

from __future__ import annotations

import asyncio
import time
from datetime import datetime
from typing import Any, Dict

from fastapi import HTTPException

from backend import config
from backend.audit import log_audit
from backend.engine import process_ghat_update
from backend.models import EngineStage, GhatUpdateRequest, HistoryEntry, StatusColor
from backend.state import AppState, reset_state


def _apply_simulated_ramp(app_state: AppState, target_pct: float = 90.0) -> Dict[str, Any]:
    """Feed simulated rising-inflow samples across the hysteresis window."""
    base_now = time.monotonic()
    zone = app_state.zones["entry_staircase"]
    cap = zone.capacity
    # Step 1..4 using simulated timestamps spanning > HYSTERESIS_S so hysteresis is genuinely exercised
    h = config.HYSTERESIS_S
    steps = [
        (base_now - h - 4.0, int(cap * 0.50), 2.0, 0.5, 30.0),
        (base_now - h - 1.0, int(cap * 0.86), 3.4, 0.18, 45.0),
        (base_now - h * 0.4, int(cap * 0.88), 3.8, 0.14, 58.0),
        (base_now, int(cap * (target_pct / 100.0)), 4.2, 0.10, 72.0),
    ]
    res: Dict[str, Any] = {}
    for ts, cnt, dens, flow, inflow in steps:
        res = process_ghat_update(
            app_state,
            GhatUpdateRequest(
                zone_id="entry_staircase",
                count=cnt,
                density=dens,
                error_band=0.25,
                confidence="MEDIUM",
                source="SIMULATED",
                flow_speed=flow,
                inflow_rate=inflow,
            ),
            now_ts=ts,
            actor="simulator",
        )
    return res


async def _run_crowd_build_async(app_state: AppState, task_id: int) -> None:
    """Gradually ramp Ghat 3 staircase 50% -> 90% over scaled 60s (or ~6s in fast demo)."""
    zone = app_state.zones["entry_staircase"]
    cap = zone.capacity
    step_delay = max(0.6, min(2.0, 10.0 * config.DEMO_TIME_SCALE))
    # First 3 steps climb 50% -> 86%, then sustain 88% -> 90% past HYSTERESIS_S
    ramp = [
        (0.55, 2.2, 0.45, 32.0),
        (0.72, 2.9, 0.25, 44.0),
        (0.86, 3.5, 0.16, 56.0),
        (0.88, 3.8, 0.12, 64.0),
        (0.90, 4.1, 0.10, 72.0),
    ]
    for idx, (pct, dens, flow, inflow) in enumerate(ramp):
        with app_state.lock:
            if app_state._scenario_task_id != task_id or app_state.active_scenario != "crowd_build":
                return
        # Ensure final step clears HYSTERESIS_S cleanly
        process_ghat_update(
            app_state,
            GhatUpdateRequest(
                zone_id="entry_staircase",
                count=int(cap * pct),
                density=dens,
                error_band=0.22,
                confidence="MEDIUM",
                source="SIMULATED",
                flow_speed=flow,
                inflow_rate=inflow,
            ),
            actor="simulator",
        )
        if idx < len(ramp) - 1:
            await asyncio.sleep(step_delay)

    # Hold one extra hysteresis beat if not yet triggered
    await asyncio.sleep(max(0.2, config.HYSTERESIS_S + 0.3))
    with app_state.lock:
        if app_state._scenario_task_id != task_id or app_state.active_scenario != "crowd_build":
            return
    process_ghat_update(
        app_state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.90),
            density=4.2,
            error_band=0.25,
            confidence="MEDIUM",
            source="SIMULATED",
            flow_speed=0.10,
            inflow_rate=76.0,
        ),
        actor="simulator",
    )


async def run_scenario(app_state: AppState, name: str, fast: bool = False) -> Dict[str, Any]:
    name = name.lower()
    valid = {"normal", "crowd_build", "full_crisis", "preflight_fail", "officer_busy"}
    if name not in valid:
        raise HTTPException(status_code=404, detail=f"Unknown scenario '{name}'")

    reset_state()
    with app_state.lock:
        app_state._scenario_task_id += 1
        task_id = app_state._scenario_task_id
        app_state.active_scenario = name

    if name == "normal":
        log_audit("simulator", "system", "SCENARIO_START", "normal", "All ghats GREEN", "OK")
        return {"scenario": "normal", "status": "GREEN", "demo_data": True}

    if name == "crowd_build":
        if fast:
            res = _apply_simulated_ramp(app_state, target_pct=90.0)
            log_audit("simulator", "system", "SCENARIO_START", "crowd_build", "Fast ramp triggered", "OK")
            return {"scenario": "crowd_build", "result": res, "demo_data": True}
        # Kick off initial 50% sample immediately and schedule background ramp
        process_ghat_update(
            app_state,
            GhatUpdateRequest(
                zone_id="entry_staircase",
                count=int(app_state.zones["entry_staircase"].capacity * 0.50),
                density=2.0,
                error_band=0.15,
                confidence="HIGH",
                source="SIMULATED",
                flow_speed=0.55,
                inflow_rate=28.0,
            ),
            actor="simulator",
        )
        asyncio.create_task(_run_crowd_build_async(app_state, task_id))
        log_audit("simulator", "system", "SCENARIO_START", "crowd_build", "Gradual ramp started", "OK")
        return {"scenario": "crowd_build", "status": "RAMPING", "demo_data": True}

    if name == "preflight_fail":
        with app_state.lock:
            ghat4 = app_state.ghats["ghat4"]
            ghat4.load_pct = 85.0
            ghat4.current_count = int(ghat4.capacity * 0.85)
            ghat4.status = StatusColor.ORANGE
        res = _apply_simulated_ramp(app_state, target_pct=90.0)
        log_audit("simulator", "system", "SCENARIO_START", "preflight_fail", "Ghat4 at 85% -> fallback Ghat5", "OK")
        return {"scenario": "preflight_fail", "result": res, "demo_data": True}

    if name == "officer_busy":
        with app_state.lock:
            for off in app_state.officers:
                if off.tier in ("primary", "backup"):
                    off.status = "BUSY"
        res = _apply_simulated_ramp(app_state, target_pct=90.0)
        log_audit("simulator", "system", "SCENARIO_START", "officer_busy", "Primary & backup BUSY -> Steward", "OK")
        return {"scenario": "officer_busy", "result": res, "demo_data": True}

    # full_crisis
    with app_state.lock:
        # Approach road RED
        app_state.roads["road_pushkar_approach"].status = StatusColor.RED
        # Officer A busy so Officer B selected cleanly
        app_state.officers[0].status = "BUSY"
        # River incident + ambulance request
        app_state.incidents.append(
            {
                "incident_id": "inc_crisis_1",
                "title": "Boat drift near Havelock Pier — 2 pilgrims assisted",
                "ghat_id": "ghat3",
                "severity": "HIGH",
                "kind": "RIVER",
                "status": "DISPATCHED",
                "ambulance_needed": True,
                "assigned_team": "ndrf_1",
                "created_at": datetime.utcnow().isoformat(),
            }
        )
        app_state.teams[0]["status"] = "ACTIVE"
        app_state.teams[2]["status"] = "ACTIVE"
    res = _apply_simulated_ramp(app_state, target_pct=90.0)
    log_audit("simulator", "system", "SCENARIO_START", "full_crisis", "Crowd + Red Road + River Incident + Ambulance", "OK")
    return {"scenario": "full_crisis", "result": res, "demo_data": True}


def inject_failure(app_state: AppState, kind: str) -> Dict[str, Any]:
    kind = kind.lower()
    if kind not in {"officer", "camera", "network", "power"}:
        raise HTTPException(status_code=404, detail=f"Unknown failure kind '{kind}'")

    with app_state.lock:
        if kind == "officer":
            app_state.officer_down_sim = True
            target_id = app_state.engine.selected_officer.officer_id if app_state.engine.selected_officer else "off_primary_a"
            for off in app_state.officers:
                if off.officer_id == target_id or off.tier == "primary":
                    off.status = "DOWN"
            if app_state.engine.stage in (EngineStage.AWAITING_ACK, EngineStage.AWAITING_CONFIRM):
                app_state.engine.stage = EngineStage.ESCALATED
                app_state.engine.red_alert = True
                app_state.engine.escalation_target = "zone_inspector"
                app_state.engine.history.append(
                    HistoryEntry(
                        stage=EngineStage.ESCALATED,
                        actor="simulator",
                        note="Assigned officer DOWN -> escalated to Zone Inspector & backup chain",
                    )
                )
            log_audit("simulator", "system", "FAIL_INJECT_OFFICER", target_id, "Officer marked DOWN", "ESCALATED")
            return {"failure": "officer", "officer_down": True, "engine_stage": app_state.engine.stage.value, "demo_data": True}

        if kind == "camera":
            app_state.camera_down = True
            zone = app_state.zones["entry_staircase"]
            zone.camera_down = True
            zone.manual_required = True
            zone.confidence = "LOW (CAMERA DOWN)"
            zone.source = "CAMERA_FAILED"
            log_audit("simulator", "system", "FAIL_INJECT_CAMERA", "entry_staircase", "Camera down; manual count required", "ALERT")
            return {"failure": "camera", "camera_down": True, "manual_required": True, "demo_data": True}

        if kind == "network":
            app_state.network_down = True
            log_audit("simulator", "system", "FAIL_INJECT_NETWORK", "system", "Network down -> cached mode active", "ALERT")
            return {"failure": "network", "network_down": True, "cached_mode": True, "demo_data": True}

        # power
        app_state.power_ups_mode = True
        log_audit("simulator", "system", "FAIL_INJECT_POWER", "system", "Mains power lost -> UPS & manual headcount mode", "ALERT")
        return {"failure": "power", "power_ups_mode": True, "demo_data": True}


def clear_failure(app_state: AppState, kind: str) -> Dict[str, Any]:
    kind = kind.lower()
    with app_state.lock:
        if kind == "network":
            app_state.network_down = False
        elif kind == "power":
            app_state.power_ups_mode = False
        elif kind == "camera":
            app_state.camera_down = False
            app_state.zones["entry_staircase"].camera_down = False
            app_state.zones["entry_staircase"].manual_required = False
            app_state.zones["entry_staircase"].confidence = "HIGH"
        elif kind == "officer":
            app_state.officer_down_sim = False
            for off in app_state.officers:
                if off.status == "DOWN":
                    off.status = "FREE"
        else:
            raise HTTPException(status_code=404, detail=f"Unknown failure kind '{kind}'")
        log_audit("simulator", "system", "FAIL_RECOVER", kind, "Failure cleared", "OK")
        return {"recovered": kind, "demo_data": True}
