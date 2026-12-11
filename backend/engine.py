"""Closed-loop crowd safety engine: Hysteresis -> DETECT -> DECIDE -> DISPATCH -> VERIFY."""

from __future__ import annotations

import time
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status

from backend import config
from backend.audit import log_audit
from backend.auth import check_not_self_approval
from backend.guards import guard_no_exit_closure
from backend.models import (
    EngineSnapshot,
    EngineStage,
    GhatUpdateRequest,
    HistoryEntry,
    Order,
    StatusColor,
)
from backend.orchestrator import correlate
from backend.preflight import run_preflight
from backend.state import AppState

ESCALATION_CHAIN = ["ghat_controller", "zone_inspector", "joint_control_room"]


def _resolve_zone_id(app_state: AppState, zone_id: str) -> str:
    if zone_id in app_state.zones:
        return zone_id
    # Graceful mapping if caller passes ghat_id or alias
    for z_id, z in app_state.zones.items():
        if z.ghat_id == zone_id:
            return z_id
    raise HTTPException(status_code=404, detail=f"Unknown zone_id '{zone_id}'")


def _record_history(app_state: AppState, stage: EngineStage, actor: str, note: str) -> None:
    app_state.engine.stage = stage
    app_state.engine.history.append(
        HistoryEntry(stage=stage, timestamp=datetime.utcnow(), actor=actor, note=note)
    )


def _inflow_rising(history: List[float]) -> bool:
    if len(history) < 3:
        return False
    a, b, c = history[-3], history[-2], history[-1]
    return a <= b <= c and c > 0


def process_ghat_update(
    app_state: AppState,
    req: GhatUpdateRequest,
    now_ts: Optional[float] = None,
    actor: str = "sensor",
) -> Dict[str, Any]:
    """Ingest count/density update, apply hysteresis, and trigger closed loop when sustained."""
    now = now_ts if now_ts is not None else time.monotonic()
    with app_state.lock:
        z_id = _resolve_zone_id(app_state, req.zone_id)
        zone = app_state.zones[z_id]
        ghat = app_state.ghats[zone.ghat_id]

        # If camera was marked down and a MANUAL count arrives, clear manual_required
        if req.source.upper() == "MANUAL":
            zone.camera_down = False
            zone.manual_required = False
            app_state.camera_down = False

        zone.count = req.count
        zone.density = round(req.density, 3)
        zone.load_pct = round(min(150.0, (req.count / max(1, zone.capacity)) * 100.0), 1)
        if req.flow_speed is not None:
            zone.flow_speed = req.flow_speed
        if req.inflow_rate is not None:
            zone.inflow_rate = req.inflow_rate

        zone.error_band = req.error_band
        zone.confidence = req.confidence
        zone.source = req.source
        zone.updated_at = datetime.utcnow()

        zone.inflow_history.append(zone.inflow_rate)
        if len(zone.inflow_history) > 20:
            zone.inflow_history = zone.inflow_history[-20:]

        zone.occupancy_history.append(zone.load_pct)
        if len(zone.occupancy_history) > 20:
            zone.occupancy_history = zone.occupancy_history[-20:]

        # Sync ghat headline metrics from primary zone
        ghat.current_count = max(req.count, int((zone.load_pct / 100.0) * ghat.capacity))
        ghat.load_pct = zone.load_pct
        ghat.flow_speed = zone.flow_speed
        ghat.inflow_rate = zone.inflow_rate
        ghat.estimated_wait_mins = max(2, int(zone.load_pct / 4.5))
        ghat.updated_at = datetime.utcnow()

        rising = _inflow_rising(zone.inflow_history)
        condition_met = (
            zone.load_pct >= config.HIGH_LOAD_PCT
            and zone.flow_speed <= config.LOW_FLOW_SPEED
            and rising
        )

        triggered = False
        if condition_met:
            if zone.hysteresis_since is None:
                zone.hysteresis_since = now
            elapsed = now - zone.hysteresis_since
            if elapsed >= config.HYSTERESIS_S:
                zone.status = StatusColor.RED
                ghat.status = StatusColor.RED
                if app_state.engine.stage in (EngineStage.IDLE, EngineStage.CLOSED):
                    reasons = [
                        f"load_pct {zone.load_pct}% >= {config.HIGH_LOAD_PCT}%",
                        f"flow_speed {zone.flow_speed} <= {config.LOW_FLOW_SPEED} m/s",
                        f"inflow_rate rising ({zone.inflow_history[-3:]})",
                        f"sustained for {elapsed:.1f}s >= {config.HYSTERESIS_S:.1f}s",
                    ]
                    _start_detect_and_decide(app_state, zone.ghat_id, z_id, reasons, actor, now)
                    triggered = True
            else:
                zone.status = StatusColor.ORANGE
                ghat.status = StatusColor.ORANGE
        else:
            zone.hysteresis_since = None
            if zone.load_pct >= config.WATCH_LOAD_PCT:
                zone.status = StatusColor.ORANGE
                ghat.status = StatusColor.ORANGE
            else:
                zone.status = StatusColor.GREEN
                ghat.status = StatusColor.GREEN

        log_audit(
            actor,
            "system",
            "GHAT_UPDATE",
            z_id,
            {
                "count": zone.count,
                "load_pct": zone.load_pct,
                "flow_speed": zone.flow_speed,
                "inflow_rate": zone.inflow_rate,
                "status": zone.status.value,
                "hysteresis_active": zone.hysteresis_since is not None,
                "triggered": triggered,
            },
            "OK",
        )

        return {
            "zone_id": z_id,
            "ghat_id": zone.ghat_id,
            "status": zone.status.value,
            "load_pct": zone.load_pct,
            "hysteresis_elapsed_s": round(now - zone.hysteresis_since, 2) if zone.hysteresis_since else 0.0,
            "hysteresis_required_s": config.HYSTERESIS_S,
            "engine_stage": app_state.engine.stage.value,
            "triggered": triggered,
            "demo_data": True,
        }


def _start_detect_and_decide(
    app_state: AppState,
    ghat_id: str,
    zone_id: str,
    reasons: List[str],
    actor: str,
    now: float,
) -> EngineSnapshot:
    app_state.engine = EngineSnapshot(
        stage=EngineStage.DETECTED,
        target_ghat_id=ghat_id,
        target_zone_id=zone_id,
        trigger_reasons=reasons,
        recommended_by="drishti_ai",
        history=[],
    )
    _record_history(app_state, EngineStage.DETECTED, actor, "; ".join(reasons))
    log_audit(actor, "system", "ENGINE_DETECTED", ghat_id, {"reasons": reasons}, "OK")

    # DECIDE: run preflight + orchestrator
    checks, chosen_option, selected_officer, plan_blocked = run_preflight(app_state, ghat_id)
    corr = correlate(app_state, ghat_id)

    app_state.engine.checklist = checks
    app_state.engine.chosen_option = chosen_option
    app_state.engine.selected_officer = selected_officer
    app_state.engine.trigger_reasons = [*reasons, *corr["recommendations"]]

    if plan_blocked or selected_officer is None:
        app_state.engine.red_alert = True
        app_state.engine.escalation_target = "joint_control_room"
        _record_history(
            app_state,
            EngineStage.ESCALATED,
            "system",
            "Preflight blocked plan (exits not open or no officer available)",
        )
        log_audit(actor, "system", "ENGINE_PREFLIGHT_BLOCKED", ghat_id, {"checks": [c.model_dump() for c in checks]}, "ESCALATED")
        return app_state.engine

    _record_history(
        app_state,
        EngineStage.DECIDED,
        "drishti_ai",
        f"Option={chosen_option}, Officer={selected_officer.name}",
    )
    _record_history(
        app_state,
        EngineStage.AWAITING_APPROVAL,
        "system",
        "AI recommends. Awaiting human approval.",
    )
    app_state.engine_deadlines = {
        "approval": now + config.APPROVAL_S,
        "ack": None,
        "confirm": None,
        "density_recheck": None,
    }
    _refresh_timer_snapshot(app_state, now)
    log_audit(
        actor,
        "system",
        "ENGINE_AWAITING_APPROVAL",
        ghat_id,
        {"chosen_option": chosen_option, "officer": selected_officer.officer_id},
        "OK",
    )
    return app_state.engine


def trigger_engine(
    app_state: AppState,
    actor: str,
    role: str,
    ghat_id: str = "ghat3",
    zone_id: str = "entry_staircase",
    now_ts: Optional[float] = None,
) -> EngineSnapshot:
    now = now_ts if now_ts is not None else time.monotonic()
    with app_state.lock:
        reasons = [f"Manual/command trigger by {actor} ({role})"]
        snap = _start_detect_and_decide(app_state, ghat_id, zone_id, reasons, actor, now)
        # Store human recommender if triggered manually so self-approval rule protects against same user approving
        snap.recommended_by = actor
        return snap


def approve_engine(
    app_state: AppState,
    actor: str,
    role: str,
    custom_instruction: Optional[str] = None,
    target_exit: Optional[str] = None,
    now_ts: Optional[float] = None,
) -> EngineSnapshot:
    now = now_ts if now_ts is not None else time.monotonic()
    with app_state.lock:
        eng = app_state.engine
        if eng.stage not in (EngineStage.AWAITING_APPROVAL, EngineStage.ESCALATED):
            raise HTTPException(
                status_code=400,
                detail=f"Cannot approve engine in stage '{eng.stage.value}'",
            )

        check_not_self_approval(eng.recommended_by, actor, eng.target_ghat_id)

        officer_target = eng.selected_officer.officer_id if eng.selected_officer else "off_primary_a"
        if target_exit:
            officer_target = target_exit

        officer_instruction = custom_instruction or "Meter entry at Gate 3A. Keep all exits open."
        # Enforce exit closure guard before creating or saving any order!
        guard_no_exit_closure(officer_instruction, target=officer_target, actor=actor, role=role)

        if eng.chosen_option == "DIVERT_GHAT5":
            pa_en = "Ghat 3 and 4 are full. Go 450 m north to Ghat 5."
            pa_te = "ఘాట్ 3 మరియు 4 నిండిపోయాయి. 450 మీటర్లు ఉత్తరాన ఘాట్ 5 కు వెళ్లండి."
            pa_hi = "घाट 3 और 4 भरे हैं। 450 मीटर उत्तर घाट 5 पर जाएं।"
        elif eng.chosen_option == "BUFFER_HOLD":
            pa_en = "Ghat 3 is full. Wait safely at shaded holding bay; water available."
            pa_te = "ఘాట్ 3 నిండింది. నీడ ఉన్న హోల్డింగ్ బేలో సురక్షితంగా వేచి ఉండండి."
            pa_hi = "घाट 3 भरा है। छायादार प्रतीक्षा क्षेत्र में सुरक्षित प्रतीक्षा करें।"
        else:
            pa_en = "Ghat 3 is full. Go 300 m north to Ghat 4."
            pa_te = "ఘాట్ 3 నిండిపోయింది. దయచేసి 300 మీటర్లు ఉత్తరాన ఉన్న ఘాట్ 4 కు వెళ్లండి."
            pa_hi = "घाट 3 भरा है। कृपया 300 मीटर उत्तर दिशा में घाट 4 पर जाएं।"

        bus_instruction = "Hold Ghat 3 shuttles for 15 minutes."

        # Guard all 3 orders before saving
        guard_no_exit_closure(pa_en, target="pa_signboard", actor=actor, role=role)
        guard_no_exit_closure(bus_instruction, target="bus_control", actor=actor, role=role)

        shuttle_check = next((c for c in eng.checklist if c.name == "shuttle_space"), None)
        shuttle_ok = shuttle_check.passed if shuttle_check else True

        orders = [
            Order(
                order_id=f"ord_{uuid.uuid4().hex[:6]}",
                kind="officer",
                target=officer_target,
                instruction=officer_instruction,
                instruction_te="గేట్ 3A వద్ద ప్రవేశాన్ని నియంత్రించండి. అన్ని ఎగ్జిట్లను తెరిచి ఉంచండి.",
                instruction_hi="गेट 3A पर प्रवेश नियंत्रित करें। सभी निकास खुले रखें।",
                requires_approval=True,
                approved=True,
                approved_by=actor,
                sent=True,
                delivered=True,
            ),
            Order(
                order_id=f"ord_{uuid.uuid4().hex[:6]}",
                kind="pa_signboard",
                target="sb_ghat3",
                instruction=pa_en,
                instruction_te=pa_te,
                instruction_hi=pa_hi,
                requires_approval=False,
                approved=True,
                approved_by="playbook_auto",
                sent=True,
                delivered=True,
            ),
            Order(
                order_id=f"ord_{uuid.uuid4().hex[:6]}",
                kind="bus_control",
                target="ghat3_shuttles",
                instruction=bus_instruction,
                instruction_te="ఘాట్ 3 షటిల్ బస్సులను 15 నిమిషాలు నిలిపివేయండి.",
                instruction_hi="घाट 3 शटल बसों को 15 मिनट के लिए रोकें।",
                requires_approval=False,
                approved=shuttle_ok,
                approved_by="playbook_auto" if shuttle_ok else None,
                sent=shuttle_ok,
                delivered=shuttle_ok,
            ),
        ]

        eng.orders = orders
        eng.red_alert = False
        eng.escalation_level = 0
        eng.escalation_target = None

        # Side effects: update signboard, PA draft/broadcast, shuttle hold, ghat diversion note
        ghat3 = app_state.ghats[eng.target_ghat_id]
        ghat3.diversion_note_en = pa_en
        ghat3.diversion_note_te = pa_te
        ghat3.diversion_note_hi = pa_hi

        sb = app_state.signboards.get("ghat3")
        if sb:
            sb["status"] = "DIVERT"
            sb["direction"] = "NORTH"
            sb["distance_m"] = 450 if eng.chosen_option == "DIVERT_GHAT5" else 300
            sb["text_en"] = pa_en
            sb["text_te"] = pa_te
            sb["text_hi"] = pa_hi
            sb["updated_at"] = datetime.utcnow().isoformat()

        if shuttle_ok and eng.target_ghat_id in app_state.shuttles:
            app_state.shuttles[eng.target_ghat_id]["held"] = True
            app_state.shuttles[eng.target_ghat_id]["hold_minutes"] = 15

        app_state.pa_drafts.insert(
            0,
            {
                "draft_id": f"pa_{uuid.uuid4().hex[:6]}",
                "ghat_id": eng.target_ghat_id,
                "text_en": pa_en,
                "text_te": pa_te,
                "text_hi": pa_hi,
                "severity": "normal",
                "status": "BROADCAST",
                "approvals": ["playbook_auto"],
                "created_by": actor,
                "created_at": datetime.utcnow().isoformat(),
            },
        )
        app_state.pa_broadcasts.insert(
            0,
            {
                "broadcast_id": f"bc_{uuid.uuid4().hex[:6]}",
                "ghat_id": eng.target_ghat_id,
                "text_en": pa_en,
                "text_te": pa_te,
                "text_hi": pa_hi,
                "severity": "normal",
                "channels": ["pa", "signboard"],
                "broadcast_by": actor,
                "timestamp": datetime.utcnow().isoformat(),
            },
        )
        app_state.public_alerts.insert(
            0,
            {
                "alert_id": f"pub_{uuid.uuid4().hex[:6]}",
                "ghat_id": eng.target_ghat_id,
                "title_en": "Diversion Notice - Ghat 3",
                "title_te": "దారి మళ్లింపు సూచన - ఘాట్ 3",
                "title_hi": "मार्ग परिवर्तन सूचना - घाट 3",
                "message_en": pa_en,
                "message_te": pa_te,
                "message_hi": pa_hi,
                "severity": "advisory",
                "approved": True,
                "replaced_by": None,
                "updated_at": datetime.utcnow().isoformat(),
            },
        )

        _record_history(app_state, EngineStage.DISPATCHED, actor, "Approved and dispatched 3 parallel orders")
        _record_history(app_state, EngineStage.AWAITING_ACK, "system", "Waiting for field officer ACK")

        app_state.engine_deadlines = {
            "approval": None,
            "ack": now + config.ACK_S,
            "confirm": None,
            "density_recheck": None,
        }
        _refresh_timer_snapshot(app_state, now)

        log_audit(actor, role, "ENGINE_APPROVE_DISPATCH", eng.target_ghat_id, {"orders": [o.order_id for o in orders]}, "OK")
        return eng


def reject_engine(app_state: AppState, actor: str, role: str, note: str = "") -> EngineSnapshot:
    with app_state.lock:
        eng = app_state.engine
        _record_history(app_state, EngineStage.IDLE, actor, f"Recommendation rejected: {note or 'No reason given'}")
        app_state.engine_deadlines = {k: None for k in app_state.engine_deadlines}
        eng.timers = {}
        log_audit(actor, role, "ENGINE_REJECT", eng.target_ghat_id, {"note": note}, "REJECTED")
        return eng


def ack_engine(app_state: AppState, actor: str, role: str, now_ts: Optional[float] = None) -> EngineSnapshot:
    now = now_ts if now_ts is not None else time.monotonic()
    with app_state.lock:
        eng = app_state.engine
        if eng.stage != EngineStage.AWAITING_ACK:
            raise HTTPException(status_code=400, detail=f"Cannot ack in stage '{eng.stage.value}'")

        if app_state.officer_down_sim:
            raise HTTPException(status_code=503, detail="Assigned officer device unreachable (simulated failure)")

        for order in eng.orders:
            if order.kind == "officer":
                order.acked = True
                order.acked_by = actor

        _record_history(app_state, EngineStage.AWAITING_CONFIRM, actor, "Field officer acknowledged order")
        app_state.engine_deadlines["ack"] = None
        app_state.engine_deadlines["confirm"] = now + config.CONFIRM_S
        _refresh_timer_snapshot(app_state, now)
        log_audit(actor, role, "ENGINE_ACK", eng.target_ghat_id, {"officer": actor}, "OK")
        return eng


def confirm_engine(app_state: AppState, actor: str, role: str, now_ts: Optional[float] = None) -> EngineSnapshot:
    now = now_ts if now_ts is not None else time.monotonic()
    with app_state.lock:
        eng = app_state.engine
        if eng.stage != EngineStage.AWAITING_CONFIRM:
            raise HTTPException(
                status_code=400,
                detail=f"Confirm requires AWAITING_CONFIRM (after ack); current stage is '{eng.stage.value}'",
            )

        officer_orders = [o for o in eng.orders if o.kind == "officer"]
        if not officer_orders or not all(o.acked for o in officer_orders):
            raise HTTPException(status_code=400, detail="Cannot confirm before officer acknowledges order")

        for order in officer_orders:
            order.confirmed = True
            order.confirmed_by = actor

        zone = app_state.zones[eng.target_zone_id]
        eng.density_at_confirm = zone.density
        _record_history(
            app_state,
            EngineStage.VERIFYING,
            actor,
            f"Entry metered confirmed at density {zone.density}/m2; watching for {config.DENSITY_RECHECK_S:.0f}s",
        )
        app_state.engine_deadlines["confirm"] = None
        app_state.engine_deadlines["density_recheck"] = now + config.DENSITY_RECHECK_S
        _refresh_timer_snapshot(app_state, now)
        log_audit(actor, role, "ENGINE_CONFIRM", eng.target_ghat_id, {"density": zone.density}, "OK")
        return eng


def tick_engine(app_state: AppState, now_ts: Optional[float] = None) -> EngineSnapshot:
    """Advance engine timers and handle approval/ack/confirm timeouts and density verification."""
    now = now_ts if now_ts is not None else time.monotonic()
    with app_state.lock:
        eng = app_state.engine
        dl = app_state.engine_deadlines

        # 1. Approval timeout -> escalate up chain, NEVER auto-execute!
        if eng.stage == EngineStage.AWAITING_APPROVAL and dl["approval"] is not None and now >= dl["approval"]:
            idx = min(eng.escalation_level, len(ESCALATION_CHAIN) - 1)
            target_role = ESCALATION_CHAIN[idx]
            eng.escalation_level = min(eng.escalation_level + 1, len(ESCALATION_CHAIN))
            eng.escalation_target = target_role
            eng.red_alert = True
            _record_history(
                app_state,
                EngineStage.ESCALATED,
                "system",
                f"Approval timeout -> escalated to {target_role}. Never auto-executed.",
            )
            dl["approval"] = now + config.APPROVAL_S if eng.escalation_level < len(ESCALATION_CHAIN) else None
            log_audit("system", "system", "APPROVAL_TIMEOUT_ESCALATED", eng.target_ghat_id, {"escalated_to": target_role}, "ESCALATED")

        elif eng.stage == EngineStage.ESCALATED and dl["approval"] is not None and now >= dl["approval"]:
            if eng.escalation_level < len(ESCALATION_CHAIN):
                target_role = ESCALATION_CHAIN[eng.escalation_level]
                eng.escalation_level += 1
                eng.escalation_target = target_role
                eng.red_alert = True
                _record_history(
                    app_state,
                    EngineStage.ESCALATED,
                    "system",
                    f"Further approval timeout -> escalated to {target_role}.",
                )
                dl["approval"] = now + config.APPROVAL_S if eng.escalation_level < len(ESCALATION_CHAIN) else None
                log_audit("system", "system", "APPROVAL_TIMEOUT_ESCALATED", eng.target_ghat_id, {"escalated_to": target_role}, "ESCALATED")

        # 2. ACK timeout -> ESCALATED + red alert
        elif eng.stage == EngineStage.AWAITING_ACK and dl["ack"] is not None and now >= dl["ack"]:
            eng.red_alert = True
            eng.escalation_target = "zone_inspector"
            dl["ack"] = None
            _record_history(
                app_state,
                EngineStage.ESCALATED,
                "system",
                "ACK timeout -> ESCALATED to zone_inspector",
            )
            log_audit("system", "system", "ACK_TIMEOUT_ESCALATED", eng.target_ghat_id, {"escalated_to": "zone_inspector"}, "ESCALATED")

        # 3. CONFIRM timeout -> ESCALATED + red alert
        elif eng.stage == EngineStage.AWAITING_CONFIRM and dl["confirm"] is not None and now >= dl["confirm"]:
            eng.red_alert = True
            eng.escalation_target = "joint_control_room"
            dl["confirm"] = None
            _record_history(
                app_state,
                EngineStage.ESCALATED,
                "system",
                "Confirm timeout -> ESCALATED to joint_control_room",
            )
            log_audit("system", "system", "CONFIRM_TIMEOUT_ESCALATED", eng.target_ghat_id, {"escalated_to": "joint_control_room"}, "ESCALATED")

        # 4. VERIFYING density recheck
        elif eng.stage == EngineStage.VERIFYING and dl["density_recheck"] is not None and now >= dl["density_recheck"]:
            dl["density_recheck"] = None
            zone = app_state.zones[eng.target_zone_id]
            ghat = app_state.ghats[eng.target_ghat_id]
            baseline = eng.density_at_confirm if eng.density_at_confirm is not None else zone.density
            if zone.density < baseline or zone.load_pct < config.HIGH_LOAD_PCT:
                eng.red_alert = False
                zone.hysteresis_since = None
                zone.status = StatusColor.ORANGE if zone.load_pct >= config.WATCH_LOAD_PCT else StatusColor.GREEN
                ghat.status = zone.status
                _record_history(
                    app_state,
                    EngineStage.CLOSED,
                    "system",
                    f"Density falling ({zone.density}/m2 vs {baseline}/m2). Loop CLOSED.",
                )
                log_audit("system", "system", "ENGINE_CLOSED", eng.target_ghat_id, {"density": zone.density, "baseline": baseline}, "CLOSED")
            else:
                reasons = [f"Density still rising/high after verify ({zone.density}/m2 >= {baseline}/m2); reopening loop"]
                _start_detect_and_decide(app_state, eng.target_ghat_id, eng.target_zone_id, reasons, "system", now)
                log_audit("system", "system", "ENGINE_REOPENED", eng.target_ghat_id, {"density": zone.density, "baseline": baseline}, "REOPENED")

        _refresh_timer_snapshot(app_state, now)
        return eng


def _refresh_timer_snapshot(app_state: AppState, now: float) -> None:
    app_state.engine.timers = {
        k: (round(max(0.0, v - now), 1) if v is not None else None)
        for k, v in app_state.engine_deadlines.items()
    }
