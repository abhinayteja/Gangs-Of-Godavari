"""Tests for simulator scenarios and failure injections (camera, network, officer, power)."""

from backend.auth import compute_hmac
from backend.tests.conftest import login_token


def test_camera_down_requires_manual_path_and_recovers(client):
    fail = client.post("/api/simulate/fail/camera")
    assert fail.status_code == 200
    assert fail.json()["manual_required"] is True

    st = client.get("/api/state").json()
    assert st["flags"]["camera_down"] is True
    assert st["zones"]["entry_staircase"]["manual_required"] is True

    # Submit manual count via /api/ghat-update with HMAC
    body = b'{"zone_id":"entry_staircase","count":700,"density":1.75,"error_band":0.3,"confidence":"MANUAL","source":"MANUAL","flow_speed":0.7,"inflow_rate":20.0}'
    sig = compute_hmac(body)
    upd = client.post(
        "/api/ghat-update",
        content=body,
        headers={"Content-Type": "application/json", "X-Signature": sig},
    )
    assert upd.status_code == 200

    st2 = client.get("/api/state").json()
    assert st2["flags"]["camera_down"] is False
    assert st2["zones"]["entry_staircase"]["source"] == "MANUAL"


def test_network_and_power_failures(client):
    net = client.post("/api/simulate/fail/network")
    assert net.status_code == 200
    assert net.json()["cached_mode"] is True

    pwr = client.post("/api/simulate/fail/power")
    assert pwr.status_code == 200
    assert pwr.json()["power_ups_mode"] is True

    st = client.get("/api/state").json()
    assert st["flags"]["network_down"] is True
    assert st["flags"]["power_ups_mode"] is True


def test_officer_failure_escalates(client):
    sc = client.post("/api/simulate/scenario/crowd_build?fast=true")
    assert sc.status_code == 200
    ghat_ctrl = login_token(client, "ghat_controller")
    app_resp = client.post("/api/engine/approve", headers={"Authorization": f"Bearer {ghat_ctrl}"})
    assert app_resp.status_code == 200

    fail_off = client.post("/api/simulate/fail/officer")
    assert fail_off.status_code == 200
    assert fail_off.json()["engine_stage"] == "ESCALATED"


def test_preflight_fail_and_officer_busy_scenarios(client):
    pf = client.post("/api/simulate/scenario/preflight_fail")
    assert pf.status_code == 200
    eng = client.get("/api/engine/state").json()
    assert eng["chosen_option"] == "DIVERT_GHAT5"

    ob = client.post("/api/simulate/scenario/officer_busy")
    assert ob.status_code == 200
    eng2 = client.get("/api/engine/state").json()
    assert eng2["selected_officer"]["tier"] == "steward"
