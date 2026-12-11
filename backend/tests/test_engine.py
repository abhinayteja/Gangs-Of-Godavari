"""Tests for closed-loop engine state transitions, escalation timeouts, and verify loop."""

import pytest
from fastapi import HTTPException

from backend import config
from backend.audit import query_audit
from backend.engine import (
    ack_engine,
    approve_engine,
    confirm_engine,
    process_ghat_update,
    tick_engine,
    trigger_engine,
)
from backend.models import EngineStage, GhatUpdateRequest
from backend.state import state


def test_approval_timeout_escalates_and_never_auto_executes():
    t0 = 1000.0
    trigger_engine(state, actor="central_command", role="central_command", now_ts=t0)
    assert state.engine.stage == EngineStage.AWAITING_APPROVAL

    # 1st timeout -> ghat_controller
    t1 = t0 + config.APPROVAL_S + 0.1
    tick_engine(state, now_ts=t1)
    assert state.engine.stage == EngineStage.ESCALATED
    assert state.engine.escalation_target == "ghat_controller"
    assert state.engine.red_alert is True
    assert state.engine.orders == []  # NEVER auto-executes

    # 2nd timeout -> zone_inspector
    t2 = t1 + config.APPROVAL_S + 0.1
    tick_engine(state, now_ts=t2)
    assert state.engine.escalation_target == "zone_inspector"
    assert state.engine.orders == []

    # 3rd timeout -> joint_control_room
    t3 = t2 + config.APPROVAL_S + 0.1
    tick_engine(state, now_ts=t3)
    assert state.engine.escalation_target == "joint_control_room"
    assert state.engine.orders == []


def test_ack_and_confirm_timeouts_escalate_and_audit():
    t0 = 2000.0
    trigger_engine(state, actor="central_command", role="central_command", now_ts=t0)
    approve_engine(state, actor="ghat_controller", role="ghat_controller", now_ts=t0 + 1.0)
    assert state.engine.stage == EngineStage.AWAITING_ACK

    # Confirm before ACK must fail
    with pytest.raises(HTTPException):
        confirm_engine(state, actor="field_officer", role="field_officer", now_ts=t0 + 2.0)

    # ACK timeout -> ESCALATED
    tick_engine(state, now_ts=t0 + 1.0 + config.ACK_S + 0.2)
    assert state.engine.stage == EngineStage.ESCALATED
    assert state.engine.red_alert is True
    assert len(query_audit(action="ACK_TIMEOUT_ESCALATED")) >= 1


def test_confirm_timeout_escalates():
    t0 = 3000.0
    trigger_engine(state, actor="central_command", role="central_command", now_ts=t0)
    approve_engine(state, actor="ghat_controller", role="ghat_controller", now_ts=t0 + 1.0)
    ack_engine(state, actor="field_officer", role="field_officer", now_ts=t0 + 2.0)
    assert state.engine.stage == EngineStage.AWAITING_CONFIRM

    tick_engine(state, now_ts=t0 + 2.0 + config.CONFIRM_S + 0.2)
    assert state.engine.stage == EngineStage.ESCALATED
    assert state.engine.red_alert is True
    assert len(query_audit(action="CONFIRM_TIMEOUT_ESCALATED")) >= 1


def test_verify_density_falling_closes_and_rising_reopens():
    t0 = 4000.0
    cap = state.zones["entry_staircase"].capacity
    process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.90),
            density=4.2,
            flow_speed=0.1,
            inflow_rate=60.0,
            source="SIMULATED",
        ),
        now_ts=t0,
    )
    trigger_engine(state, actor="central_command", role="central_command", now_ts=t0)
    approve_engine(state, actor="ghat_controller", role="ghat_controller", now_ts=t0 + 1.0)
    ack_engine(state, actor="field_officer", role="field_officer", now_ts=t0 + 2.0)
    confirm_engine(state, actor="field_officer", role="field_officer", now_ts=t0 + 3.0)
    assert state.engine.stage == EngineStage.VERIFYING

    # Case 1: density still high/rising -> reopens loop
    process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.95),
            density=4.5,
            flow_speed=0.08,
            inflow_rate=65.0,
            source="SIMULATED",
        ),
        now_ts=t0 + 4.0,
    )
    tick_engine(state, now_ts=t0 + 3.0 + config.DENSITY_RECHECK_S + 0.2)
    assert state.engine.stage == EngineStage.AWAITING_APPROVAL
    assert len(query_audit(action="ENGINE_REOPENED")) >= 1

    # Case 2: approve, ack, confirm, then density falls -> CLOSED
    approve_engine(state, actor="ghat_controller", role="ghat_controller", now_ts=t0 + 15.0)
    ack_engine(state, actor="field_officer", role="field_officer", now_ts=t0 + 16.0)
    confirm_engine(state, actor="field_officer", role="field_officer", now_ts=t0 + 17.0)
    process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.55),
            density=2.2,
            flow_speed=0.8,
            inflow_rate=18.0,
            source="SIMULATED",
        ),
        now_ts=t0 + 18.0,
    )
    tick_engine(state, now_ts=t0 + 17.0 + config.DENSITY_RECHECK_S + 0.2)
    assert state.engine.stage == EngineStage.CLOSED
