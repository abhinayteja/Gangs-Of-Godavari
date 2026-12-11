"""Tests for 5-point preflight checks: ghat4->ghat5->buffer_hold fallback and officer selection chain."""

from backend.preflight import run_preflight
from backend.state import state


def test_preflight_fallback_ghat4_to_ghat5_to_buffer_hold():
    # Normal: ghat4 has plenty of headroom
    checks, option, officer, blocked = run_preflight(state, "ghat3")
    assert len(checks) == 5
    assert option == "DIVERT_GHAT4"
    assert officer.tier == "primary"
    assert blocked is False

    # Ghat4 > 80% projected -> falls back to Ghat5
    state.ghats["ghat4"].load_pct = 85.0
    checks2, option2, _, _ = run_preflight(state, "ghat3")
    assert option2 == "DIVERT_GHAT5"
    alt_check = next(c for c in checks2 if c.name == "alt_ghat_headroom")
    assert "fallback to Ghat 5" in alt_check.reason

    # Ghat5 also > 80% -> BUFFER_HOLD
    state.ghats["ghat5"].load_pct = 84.0
    checks3, option3, _, _ = run_preflight(state, "ghat3")
    assert option3 == "BUFFER_HOLD"
    alt_check3 = next(c for c in checks3 if c.name == "alt_ghat_headroom")
    assert alt_check3.passed is False
    assert "buffer hold" in alt_check3.reason.lower()


def test_officer_selection_chain():
    # Primary busy -> backup
    state.officers[0].status = "BUSY"
    checks, _, officer, _ = run_preflight(state, "ghat3")
    assert officer.tier == "backup"
    off_check = next(c for c in checks if c.name == "officer")
    assert "BUSY" in off_check.reason

    # Primary & backup busy -> steward
    state.officers[1].status = "BUSY"
    _, _, officer2, _ = run_preflight(state, "ghat3")
    assert officer2.tier == "steward"

    # Primary, backup, steward busy -> zone_inspector
    state.officers[2].status = "BUSY"
    _, _, officer3, _ = run_preflight(state, "ghat3")
    assert officer3.tier == "zone_inspector"
