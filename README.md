# DRISHTI — Godavari Pushkaralu 2027 Crowd Safety Command Platform

> **DEMO DATA — SIMULATION ONLY — NOT FOR REAL EMERGENCY USE**

**SEE THE CITY. READ THE CROWD. PROTECT THE PEOPLE.**

DRISHTI is a closed-loop crowd safety command platform built for Godavari Pushkaralu 2027 (Rajahmundry). It pairs anonymous edge crowd telemetry with human-governed decision support (`DETECT -> DECIDE -> DISPATCH -> VERIFY`), a Dark Ops 3D Godavari City Twin, a mobile Telugu-first Field Officer app with offline queuing, a multilingual PA & Signboard console, and a whitelisted Public Pilgrim Portal.

## Quick Start

### 1. Environment Variables
```bash
export DEMO_TIME_SCALE=0.2
export DEMO_DATA=true
export HMAC_SECRET=godavari-2027-hmac
export JWT_SECRET=drishti-jwt-demo
```

### 2. Run Everything (Demo Mode)
- **Linux/macOS:**
  ```bash
  chmod +x run_demo.sh
  ./run_demo.sh
  ```
- **Windows:**
  ```bat
  run_demo.bat
  ```

### 3. URLs
- **Central Command (3D Twin):** http://localhost:3000
- **Field Officer App (Mobile / Telugu default):** http://localhost:3000/field
- **PA Announcer Console:** http://localhost:3000/announcer
- **Variable Message Signboard:** http://localhost:3000/signboard/ghat3
- **Public Pilgrim Portal:** http://localhost:8080
- **Backend API Docs:** http://localhost:8000/docs

## Running Tests
```bash
python -m pytest -v
cd frontend && npm run build
```

## Key Demo Roles (Password: `demo`)
`central_command`, `ghat_controller`, `zone_inspector`, `joint_control_room`, `field_officer`, `steward`, `traffic_controller`, `medical_controller`, `announcer`, `announcer_2`, `public_viewer`.
