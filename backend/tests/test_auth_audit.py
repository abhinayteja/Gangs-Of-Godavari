"""Tests for JWT authentication, RBAC, HMAC, self-approval, two-approver rule, and audit log."""

from backend.audit import query_audit
from backend.auth import compute_hmac
from backend.tests.conftest import login_token


def test_login_and_role_enforcement_403_plus_audit(client):
    token = login_token(client, "public_viewer")
    resp = client.post(
        "/api/engine/trigger",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 403
    logs = query_audit(action="AUTH_FORBIDDEN")
    assert len(logs) >= 1
    assert logs[0]["user"] == "public_viewer"
    assert logs[0]["result"] == "DENIED_403"


def test_hospital_receiving_status_only_medical_controller(client):
    cmd_token = login_token(client, "central_command")
    resp = client.post(
        "/api/hospitals/status",
        json={"hospital_id": "hosp_ggh", "receiving_status": "LIMITED"},
        headers={"Authorization": f"Bearer {cmd_token}"},
    )
    assert resp.status_code == 403

    med_token = login_token(client, "medical_controller")
    ok = client.post(
        "/api/hospitals/status",
        json={"hospital_id": "hosp_ggh", "receiving_status": "LIMITED", "available_beds": 18},
        headers={"Authorization": f"Bearer {med_token}"},
    )
    assert ok.status_code == 200
    assert ok.json()["hospital"]["receiving_status"] == "LIMITED"


def test_self_approval_rejected(client):
    cmd_token = login_token(client, "central_command")
    trig = client.post("/api/engine/trigger", headers={"Authorization": f"Bearer {cmd_token}"})
    assert trig.status_code == 200

    # Same user cannot approve own recommendation
    same_app = client.post("/api/engine/approve", headers={"Authorization": f"Bearer {cmd_token}"})
    assert same_app.status_code == 403
    assert "Self-approval" in same_app.json()["detail"]

    # Different authorized approver succeeds
    ghat_token = login_token(client, "ghat_controller")
    diff_app = client.post("/api/engine/approve", headers={"Authorization": f"Bearer {ghat_token}"})
    assert diff_app.status_code == 200


def test_two_different_approvers_for_critical_pa(client):
    ann1 = login_token(client, "announcer")
    ann2 = login_token(client, "announcer_2")

    draft_resp = client.post(
        "/api/pa/drafts",
        json={
            "ghat_id": "ghat3",
            "text_en": "Keep east emergency lane clear for medical vehicle.",
            "text_te": "అంబులెన్స్ కోసం తూర్పు లేన్‌ను ఖాళీగా ఉంచండి.",
            "text_hi": "एम्बुलेंस के लिए पूर्वी लेन खाली रखें।",
            "severity": "critical",
        },
        headers={"Authorization": f"Bearer {ann1}"},
    )
    assert draft_resp.status_code == 200
    draft_id = draft_resp.json()["draft"]["draft_id"]

    # 1st approval
    a1 = client.post(
        "/api/pa/approve",
        json={"draft_id": draft_id},
        headers={"Authorization": f"Bearer {ann1}"},
    )
    assert a1.status_code == 200
    assert a1.json()["draft"]["status"] == "PENDING_SECOND_APPROVAL"

    # Same user trying 2nd approval -> rejected
    a1_dup = client.post(
        "/api/pa/approve",
        json={"draft_id": draft_id},
        headers={"Authorization": f"Bearer {ann1}"},
    )
    assert a1_dup.status_code == 403

    # Broadcast before 2nd approval -> rejected
    bc_early = client.post(
        "/api/pa/broadcast",
        json={"draft_id": draft_id, "channels": ["pa"]},
        headers={"Authorization": f"Bearer {ann1}"},
    )
    assert bc_early.status_code == 403

    # Different user approves -> APPROVED -> broadcast succeeds
    a2 = client.post(
        "/api/pa/approve",
        json={"draft_id": draft_id},
        headers={"Authorization": f"Bearer {ann2}"},
    )
    assert a2.status_code == 200
    assert a2.json()["draft"]["status"] == "APPROVED"

    bc_ok = client.post(
        "/api/pa/broadcast",
        json={"draft_id": draft_id, "channels": ["pa", "public"]},
        headers={"Authorization": f"Bearer {ann1}"},
    )
    assert bc_ok.status_code == 200


def test_hmac_verification_on_ghat_update(client):
    body = b'{"zone_id":"entry_staircase","count":800,"density":2.0,"error_band":0.1,"confidence":"HIGH","source":"CAMERA"}'
    no_sig = client.post("/api/ghat-update", content=body, headers={"Content-Type": "application/json"})
    assert no_sig.status_code == 401

    bad_sig = client.post(
        "/api/ghat-update",
        content=body,
        headers={"Content-Type": "application/json", "X-Signature": "deadbeef"},
    )
    assert bad_sig.status_code == 403

    good_sig = compute_hmac(body)
    ok = client.post(
        "/api/ghat-update",
        content=body,
        headers={"Content-Type": "application/json", "X-Signature": good_sig},
    )
    assert ok.status_code == 200
    assert ok.json()["demo_data"] is True
