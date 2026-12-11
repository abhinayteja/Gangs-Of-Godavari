"""Tests for crowd detection hysteresis (no single-spike flicker, requires full persistence window)."""

from backend import config
from backend.engine import process_ghat_update
from backend.models import EngineStage, GhatUpdateRequest
from backend.state import state


def test_no_flicker_on_single_spike():
    cap = state.zones["entry_staircase"].capacity
    # Single spike >= 85% at t=100, then drops back to 60% at t=101
    r1 = process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.90),
            density=4.0,
            flow_speed=0.1,
            inflow_rate=60.0,
            source="CAMERA",
        ),
        now_ts=100.0,
    )
    assert r1["triggered"] is False
    assert r1["status"] == "ORANGE"
    assert state.engine.stage == EngineStage.IDLE

    # Drops back -> hysteresis resets
    r2 = process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.60),
            density=2.4,
            flow_speed=0.8,
            inflow_rate=20.0,
            source="CAMERA",
        ),
        now_ts=101.0,
    )
    assert r2["triggered"] is False
    assert r2["status"] == "GREEN"
    assert state.zones["entry_staircase"].hysteresis_since is None


def test_hysteresis_requires_full_persistence_window():
    cap = state.zones["entry_staircase"].capacity
    t0 = 200.0

    # Sample 1 at t0: condition met, window starts
    r1 = process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.88),
            density=3.8,
            flow_speed=0.12,
            inflow_rate=40.0,
            source="CAMERA",
        ),
        now_ts=t0,
    )
    assert r1["triggered"] is False
    assert state.engine.stage == EngineStage.IDLE

    # Sample 2 before HYSTERESIS_S completes -> still not triggered
    half = t0 + (config.HYSTERESIS_S * 0.5)
    r2 = process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.89),
            density=3.9,
            flow_speed=0.11,
            inflow_rate=50.0,
            source="CAMERA",
        ),
        now_ts=half,
    )
    assert r2["triggered"] is False
    assert state.engine.stage == EngineStage.IDLE

    # Sample 3 at >= HYSTERESIS_S -> triggers DETECT -> AWAITING_APPROVAL
    full = t0 + config.HYSTERESIS_S + 0.1
    r3 = process_ghat_update(
        state,
        GhatUpdateRequest(
            zone_id="entry_staircase",
            count=int(cap * 0.90),
            density=4.2,
            flow_speed=0.10,
            inflow_rate=60.0,
            source="CAMERA",
        ),
        now_ts=full,
    )
    assert r3["triggered"] is True
    assert r3["status"] == "RED"
    assert state.engine.stage == EngineStage.AWAITING_APPROVAL
