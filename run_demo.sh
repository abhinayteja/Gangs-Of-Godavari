#!/bin/bash
set -e
export DEMO_TIME_SCALE=${DEMO_TIME_SCALE:-0.2}
export DEMO_DATA=true
export HMAC_SECRET=${HMAC_SECRET:-godavari-2027-hmac}
export JWT_SECRET=${JWT_SECRET:-drishti-jwt-demo}
export USER_SITE_SYNC_URL=${USER_SITE_SYNC_URL:-http://127.0.0.1:3001/api/iccc/sync}

echo "Starting DRISHTI Two-Website Demo (DEMO DATA - SIMULATION ONLY)..."
uvicorn backend.main:app --host 0.0.0.0 --port 8000 &
PID_API=$!

python services/cv_counter.py --mock --api http://localhost:8000 &
PID_CV=$!

(cd frontend && npm run dev) &
PID_FE=$!

(cd static_page && MAIN_PANEL_API_URL=http://127.0.0.1:8000/api/public/iccc-feed MAIN_PANEL_BASE_URL=http://127.0.0.1:8000 npm run dev -- -p 3001) &
PID_USER=$!

trap "kill $PID_API $PID_CV $PID_FE $PID_USER 2>/dev/null || true" EXIT

echo "--------------------------------------------------------"
echo "1. Control Panel Website : http://localhost:3000"
echo "   Field / PA / Signboard: /field, /announcer, /signboard/ghat3"
echo "2. User Website          : http://localhost:3001"
echo "   Backend API           : http://localhost:8000/docs"
echo "--------------------------------------------------------"
wait
