# Security Verification Checklist

- [x] **Pydantic v2 Validation**: Every POST body validated via strict Pydantic v2 schemas (`backend/models.py`).
- [x] **RBAC + Audit on 403**: Every role-restricted endpoint uses `require_roles()` and logs `AUTH_FORBIDDEN` (`DENIED_403`) in SQLite `audit_logs`.
- [x] **HMAC Sensor Auth**: `POST /api/ghat-update` enforces `X-Signature` HMAC-SHA256 verification (`verify_hmac_request`).
- [x] **Self-Approval Guard**: `check_not_self_approval()` prevents any operator from approving their own recommendation.
- [x] **Two-Approver Critical PA Rule**: `guard_two_approvers()` enforces two distinct approvers for `critical` PA broadcasts.
- [x] **Exit Closure Guard**: `guard_no_exit_closure()` blocks any order attempting to close/lock/block an exit.
- [x] **Public Gateway Whitelist & Rate Limit**: `/api/public/ghats` returns strictly whitelisted fields, enforces `60 req/min/IP`, and sets `Cache-Control: max-age=5`.
- [x] **No Secrets Committed**: Secrets read from environment variables with explicit demo-only fallbacks.
