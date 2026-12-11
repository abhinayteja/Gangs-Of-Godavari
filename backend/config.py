"""Configuration constants and scaled timers for DRISHTI."""

import os

DEMO_TIME_SCALE: float = float(os.getenv("DEMO_TIME_SCALE", "1.0"))
DEMO_DATA: bool = os.getenv("DEMO_DATA", "true").lower() in ("1", "true", "yes")
DEMO_SECRET_KEY: str = os.getenv("DEMO_SECRET_KEY", "demo-secret-key-change-in-prod")
HMAC_SECRET: str = os.getenv("HMAC_SECRET", "godavari-2027-hmac")
JWT_SECRET: str = os.getenv("JWT_SECRET", "drishti-jwt-demo")
JWT_ALGORITHM: str = "HS256"
JWT_EXPIRE_MINUTES: int = 480

# Scaled closed-loop timers (seconds)
HYSTERESIS_S: float = 20.0 * DEMO_TIME_SCALE
APPROVAL_S: float = 20.0 * DEMO_TIME_SCALE
ACK_S: float = 60.0 * DEMO_TIME_SCALE
CONFIRM_S: float = 180.0 * DEMO_TIME_SCALE
DENSITY_RECHECK_S: float = 120.0 * DEMO_TIME_SCALE

# Thresholds (planning values - configurable by authorities)
HIGH_LOAD_PCT: float = 85.0
LOW_FLOW_SPEED: float = 0.2
WATCH_LOAD_PCT: float = 70.0
PREFLIGHT_ALT_MAX_PCT: float = 80.0

# Public gateway rate limit
PUBLIC_RATE_LIMIT_PER_MIN: int = 60

# Audit DB path
AUDIT_DB_PATH: str = os.getenv(
    "DRISHTI_AUDIT_DB",
    os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "audit.db"),
)

# Standby replication
STANDBY_PRIMARY_URL: str = os.getenv("STANDBY_PRIMARY_URL", "")

# Separate User Website (static_page) push sync target
USER_SITE_SYNC_URL: str = os.getenv("USER_SITE_SYNC_URL", "http://127.0.0.1:3001/api/iccc/sync")
