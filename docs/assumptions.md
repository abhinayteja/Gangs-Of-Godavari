# DRISHTI Architecture & Build Assumptions

1. **Simulation-Only Notice**: Every API response, UI screen, signboard, and CV overlay includes `demo_data: true` / `DEMO DATA - SIMULATION ONLY - NOT FOR REAL EMERGENCY USE`.
2. **Provisional Geographic Coordinates**: All coordinates in `data/ghats.geojson`, `data/roads.geojson`, and `data/facilities.geojson` are approximate coordinates around Rajahmundry Godavari Pushkaralu ghats and explicitly marked `verified: false` ("provisional").
3. **Scaled Timers**: `DEMO_TIME_SCALE` defaults to `1.0` in code/tests unless overridden by environment variable (`0.2` in `run_demo.sh` / `run_demo.bat` for a ~6-minute live walkthrough).
4. **Zone-to-Ghat Mapping**: `entry_staircase` maps to `ghat3` (Pushkar Ghat). Both `entry_staircase` and `ghat3` updates normalize cleanly against `ghat3` capacity and metrics.
5. **Authentication for Demo Roles**: Demo accounts (`central_command`, `ghat_controller`, `zone_inspector`, `joint_control_room`, `field_officer`, `steward`, `traffic_controller`, `medical_controller`, `announcer`, `public_viewer`) authenticate via `POST /api/auth/login` with password `demo` (configured via env/demo store, never hardcoded in production).
6. **CV Model Fallback**: `services/cv_counter.py` uses `ultralytics` YOLOv8n (`person` class only) when running against video/camera feeds and supports `--mock` mode without requiring GPU/camera hardware.
7. **Single-Process Async Engine**: State resides in a thread-safe in-memory store (`backend/state.py`) backed by SQLite audit logging (`data/audit.db`), with optional `--standby` HTTP polling mirror every 2s.
