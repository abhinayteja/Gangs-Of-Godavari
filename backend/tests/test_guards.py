"""Tests for safety guard blocking any exit closure or exit-targeted order."""

import pytest

from backend.audit import query_audit
from backend.guards import ExitClosureGuardError, guard_no_exit_closure
from backend.tests.conftest import login_token


@pytest.mark.parametrize(
    "instruction,target",
    [
        ("close exit 2 immediately", "gate_3a"),
        ("Please lock gate 4 to stop crowd", "gate_4"),
        ("Meter crowd", "exit_2"),
        ("Block exit corridor", "ghat3"),
    ],
)
def test_guard_rejects_exit_closure_and_audits(instruction, target):
    with pytest.raises(ExitClosureGuardError):
        guard_no_exit_closure(instruction, target=target, actor="tester", role="central_command")

    logs = query_audit(action="GUARD_EXIT_CLOSURE")
    assert len(logs) >= 1
    assert logs[0]["result"] == "REJECTED"


def test_guard_allows_entry_metering():
    guard_no_exit_closure(
        "Meter entry at Gate 3A. Keep all exits open.",
        target="off_primary_a",
        actor="tester",
        role="central_command",
    )


def test_approve_endpoint_blocks_exit_closure_order(client):
    cmd = login_token(client, "central_command")
    ghat_ctrl = login_token(client, "ghat_controller")

    client.post("/api/engine/trigger", headers={"Authorization": f"Bearer {cmd}"})
    resp = client.post(
        "/api/engine/approve",
        json={"custom_instruction": "close exit 2 now"},
        headers={"Authorization": f"Bearer {ghat_ctrl}"},
    )
    assert resp.status_code == 400
    assert "exit" in resp.json()["detail"].lower()
