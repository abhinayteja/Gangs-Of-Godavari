"""Tests for Public Gateway whitelist, corrections, rate limit, and full E2E crisis lifecycle."""

import time

from backend import config
from backend.audit import query_audit
from backend.auth import compute_hmac
from backend.public_gateway import PUBLIC_GHAT_WHITELIST
from backend.state import state
from backend.tests.conftest import login_token


def test_public_gateway_whitelist_and_correction(client):
    # Ensure unapproved alert is never exposed
    state.public_alerts.append(
        {
            "alert_id": "unapproved_1",
            "ghat_id": "ghat3",
            "title_en": "Internal Draft",
            "title_te": "డ్రాఫ్ట్",
            "title_hi": "ड्राफ्ट",
            "message_en": "Do not publish",
            "message_te": "వద్దు",
            "message_hi": "नहीं",
            "severity": "advisory",
            "approved": False,
            "replaced_by": None,
            "updated_at": "2027-01-01T00:00:00",
        }
    )

    ghats_resp = client.get("/api/public/ghats")
    assert ghats_resp.status_code == 200
    assert "max-age=5" in ghats_resp.headers.get("cache-control", "")
    data = ghats_resp.json()
    assert data["demo_data"] is True
    for g in data["ghats"]:
        assert set(g.keys()) <= set(PUBLIC_GHAT_WHITELIST)
        assert "exits" not in g
        assert "holding_current" not in g

    alerts_resp = client.get("/api/public/alerts").json()
    assert all(a["alert_id"] != "unapproved_1" for a in alerts_resp["alerts"])

    # Publish approved alert then replace with correction
    ann = login_token(client, "announcer")
    c1 = client.post(
        "/api/public/clarify",
        json={
            "title_en": "Initial Notice",
            "title_te": "ప్రారంభ ప్రకటన",
            "title_hi": "प्रारंभिक सूचना",
            "message_en": "Use Ghat 4.",
            "message_te": "ఘాట్ 4 వాడండి.",
            "message_hi": "घाट 4 का उपयोग करें।",
            "severity": "advisory",
        },
        headers={"Authorization": f"Bearer {ann}"},
    ).json()["alert"]

    c2 = client.post(
        "/api/public/clarify",
        json={
            "replaces_alert_id": c1["alert_id"],
            "title_en": "Corrected Notice",
            "title_te": "సవరించిన ప్రకటన",
            "title_hi": "संशोधित सूचना",
            "message_en": "Ghat 3 is open again.",
            "message_te": "ఘాట్ 3 మళ్లీ తెరవబడింది.",
            "message_hi": "घाट 3 फिर से खुल गया है।",
            "severity": "normal",
        },
        headers={"Authorization": f"Bearer {ann}"},
    ).json()["alert"]

    visible_ids = [a["alert_id"] for a in client.get("/api/public/alerts").json()["alerts"]]
    assert c1["alert_id"] not in visible_ids
    assert c2["alert_id"] in visible_ids


def test_public_rate_limit_60_per_min(client):
    for _ in range(60):
        r = client.get("/api/public/ghats")
        assert r.status_code == 200
    r61 = client.get("/api/public/ghats")
    assert r61.status_code == 429


def test_e2e_full_crisis_to_closed_with_audit_and_public_whitelist(client):
    # 1. Trigger full_crisis
    sc = client.post("/api/simulate/scenario/full_crisis")
    assert sc.status_code == 200
    eng = client.get("/api/engine/state").json()
    assert eng["stage"] == "AWAITING_APPROVAL"

    # 2. Approve by central_command
    cmd_tok = login_token(client, "central_command")
    app_r = client.post("/api/engine/approve", headers={"Authorization": f"Bearer {cmd_tok}"})
    assert app_r.status_code == 200
    assert app_r.json()["stage"] == "AWAITING_ACK"
    assert len(app_r.json()["orders"]) == 3

    # 3. Ack by field_officer
    off_tok = login_token(client, "field_officer")
    ack_r = client.post("/api/engine/ack", headers={"Authorization": f"Bearer {off_tok}"})
    assert ack_r.status_code == 200
    assert ack_r.json()["stage"] == "AWAITING_CONFIRM"

    # 4. Confirm by field_officer
    conf_r = client.post("/api/engine/confirm", headers={"Authorization": f"Bearer {off_tok}"})
    assert conf_r.status_code == 200
    assert conf_r.json()["stage"] == "VERIFYING"

    # 5. Density falls via HMAC update, wait out scaled DENSITY_RECHECK_S -> CLOSED
    cap = state.zones["entry_staircase"].capacity
    low_body = f'{{"zone_id":"entry_staircase","count":{int(cap*0.45)},"density":1.8,"error_band":0.1,"confidence":"HIGH","source":"CAMERA","flow_speed":0.9,"inflow_rate":15.0}}'.encode()
    client.post(
        "/api/ghat-update",
        content=low_body,
        headers={"Content-Type": "application/json", "X-Signature": compute_hmac(low_body)},
    )
    time.sleep(config.DENSITY_RECHECK_S + 0.1)
    final_eng = client.get("/api/engine/state").json()
    assert final_eng["stage"] == "CLOSED"

    # 6. Public output whitelisted
    pub = client.get("/api/public/ghats").json()
    assert pub["demo_data"] is True
    for g in pub["ghats"]:
        assert set(g.keys()) <= set(PUBLIC_GHAT_WHITELIST)

    # 7. Audit contains every step
    actions = {row["action"] for row in query_audit(limit=200)}
    for expected in (
        "SCENARIO_START",
        "ENGINE_DETECTED",
        "ENGINE_APPROVE_DISPATCH",
        "ENGINE_ACK",
        "ENGINE_CONFIRM",
        "ENGINE_CLOSED",
    ):
        assert expected in actions


def test_iccc_feed_and_admin_push_rbac_and_audit(client):
    # Trigger crisis & approve so calculated rebalance + advisories exist
    client.post("/api/simulate/scenario/full_crisis")
    cmd_tok = login_token(client, "central_command")
    client.post("/api/engine/approve", headers={"Authorization": f"Bearer {cmd_tok}"})

    # Public ICCC feed must be strictly public-safe & mapped
    feed_resp = client.get("/api/public/iccc-feed")
    assert feed_resp.status_code == 200
    feed = feed_resp.json()
    assert feed["demo_data"] is True
    assert feed["source"] == "DRISHTI_MAIN_PANEL"
    assert feed["featured_rebalance"] is not None
    assert feed["featured_rebalance"]["crowded_ghat_id"] == 1
    for g in feed["ghats"]:
        assert "exits" not in g
        assert "holding_current" not in g

    # Public viewer cannot trigger admin push -> 403
    pub_tok = login_token(client, "public_viewer")
    denied = client.post(
        "/api/admin/push-to-user-site",
        headers={"Authorization": f"Bearer {pub_tok}"},
    )
    assert denied.status_code == 403

    # Authorized central_command pushes and creates audit entry
    pushed = client.post(
        "/api/admin/push-to-user-site",
        headers={"Authorization": f"Bearer {cmd_tok}"},
    )
    assert pushed.status_code == 200
    assert pushed.json()["demo_data"] is True
    actions = {row["action"] for row in query_audit(limit=50)}
    assert "PUSH_TO_USER_WEBSITE" in actions

