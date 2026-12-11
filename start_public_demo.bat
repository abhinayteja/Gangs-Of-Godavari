@echo off
set DEMO_TIME_SCALE=0.2
set DEMO_DATA=true
set HMAC_SECRET=godavari-2027-hmac
set JWT_SECRET=drishti-jwt-demo

echo Starting DRISHTI Unified Server + Public HTTPS Tunnel...
start "DRISHTI Backend (8000)" cmd /k "python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000"
timeout /t 2 /nobreak >nul
start "DRISHTI Frontend (3000)" cmd /k "cd frontend && npm.cmd run start"
timeout /t 3 /nobreak >nul

echo Opening Cloudflare Quick Tunnel (copy the https://*.trycloudflare.com URL shown below)...
"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://127.0.0.1:3000 --no-autoupdate
