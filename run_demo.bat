@echo off
set DEMO_TIME_SCALE=0.2
set DEMO_DATA=true
set HMAC_SECRET=godavari-2027-hmac
set JWT_SECRET=drishti-jwt-demo
set USER_SITE_SYNC_URL=http://127.0.0.1:3001/api/iccc/sync

echo Starting DRISHTI Two-Website Demo (DEMO DATA - SIMULATION ONLY)...
start "DRISHTI Backend (8000)" cmd /k "python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000"
timeout /t 2 /nobreak >nul
start "DRISHTI CV Mock" cmd /k "python services/cv_counter.py --mock --api http://localhost:8000"
start "1. Control Panel (3000)" cmd /k "cd frontend && npm.cmd run dev"
start "2. User Website static_page (3001)" cmd /k "cd static_page && set MAIN_PANEL_API_URL=http://127.0.0.1:8000/api/public/iccc-feed&& set MAIN_PANEL_BASE_URL=http://127.0.0.1:8000&& npm.cmd run dev -- -p 3001"

echo.
echo 1. Control Panel Website : http://localhost:3000
echo    - Field Officer App   : http://localhost:3000/field
echo    - PA Announcer        : http://localhost:3000/announcer
echo    - Signboard (Ghat 3)  : http://localhost:3000/signboard/ghat3
echo 2. User Website          : http://localhost:3001
echo    - Backend API Docs    : http://localhost:8000/docs
