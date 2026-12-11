# DRISHTI — Technical Specification
**Tagline:** SEE THE CITY. READ THE CROWD. PROTECT THE PEOPLE.  
**Notice:** DEMO DATA — SIMULATION ONLY — NOT FOR REAL EMERGENCY USE

## Architecture
- **Backend (`backend/`)**: FastAPI + Pydantic v2 + PyJWT + SQLite audit log + WebSocket `/ws/live` + closed-loop engine (`DETECT -> DECIDE -> DISPATCH -> VERIFY`).
- **CV Service (`services/`)**: YOLOv8n (`person` class only) + anonymous centroid line crossing + perspective homography + `--mock` mode + `density_model.py` dense-crowd stub.
- **Command Frontend (`frontend/`)**: Next.js 14 App Router + Tailwind Dark Ops UI (`#0A1931` Navy, `#00FFFF` Godavari Glow, `#00D4FF` Cyan Info) with 3D Digital Twin & Leaflet Geo-Map, `/field` mobile app, `/announcer` PA console, and `/signboard/[id]` VMS display.
- **Public Gateway (`public-site/`)**: Static HTML/JS pilgrim portal polling whitelisted `/api/public/ghats` & `/api/public/alerts` with Telugu default and localStorage fallback.

## Safety Invariants
1. **Human-in-the-Loop**: AI recommends; humans approve all physical crowd-control actions.
2. **Exit Closure Guard**: `guard_no_exit_closure()` rejects any order closing/locking/blocking an exit; barricades mean entry metering only.
3. **Escalation Chain**: Silent approvers/officers escalate (`ghat_controller -> zone_inspector -> joint_control_room`) and never auto-execute physical orders.
4. **Two-Approver Critical Rule**: Public/PA `critical` broadcasts require two distinct approvers.
5. **No Self-Approval**: A user cannot approve their own recommendation.
