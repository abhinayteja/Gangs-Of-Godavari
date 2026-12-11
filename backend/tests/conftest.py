"""Shared pytest fixtures for DRISHTI backend tests."""

import os
import tempfile
import pytest
from fastapi.testclient import TestClient

from backend import config

# Redirect audit DB to temp file before importing main app
_tmp_db = os.path.join(tempfile.gettempdir(), "drishti_test_audit.db")
config.AUDIT_DB_PATH = _tmp_db
config.DEMO_TIME_SCALE = 0.05  # Fast scaled timers for deterministic tests
config.HYSTERESIS_S = 20.0 * config.DEMO_TIME_SCALE
config.APPROVAL_S = 20.0 * config.DEMO_TIME_SCALE
config.ACK_S = 60.0 * config.DEMO_TIME_SCALE
config.CONFIRM_S = 180.0 * config.DEMO_TIME_SCALE
config.DENSITY_RECHECK_S = 120.0 * config.DEMO_TIME_SCALE
config.USER_SITE_SYNC_URL = ""  # Avoid outbound HTTP calls to port 3001 during unit tests

from backend.audit import clear_audit, init_db
from backend.main import app
from backend.public_gateway import reset_rate_limits
from backend.state import reset_state


@pytest.fixture(autouse=True)
def _clean_state():
    init_db()
    clear_audit()
    reset_state()
    reset_rate_limits()
    yield
    reset_state()
    reset_rate_limits()


@pytest.fixture()
def client() -> TestClient:
    with TestClient(app) as c:
        yield c


def login_token(client: TestClient, username: str, password: str = "demo") -> str:
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["token"]
