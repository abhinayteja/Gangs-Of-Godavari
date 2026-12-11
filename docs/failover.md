# Failover & Hot Standby Guide

1. **Primary Instance**: Runs on port `8000`:
   ```bash
   python -m backend.main --port 8000
   ```
2. **Hot Standby Instance**: Mirrors primary `/api/state` every 2 seconds via `--standby`:
   ```bash
   STANDBY_PRIMARY_URL=http://localhost:8000 python -m backend.main --port 8001 --standby
   ```
3. **Field Offline Queue**: Field Officer terminals queue `ACKNOWLEDGE`, `ENTRY METERED`, and `Manual Count` requests in browser `localStorage` and automatically replay them when connectivity restores.
4. **Public Portal Cache**: `public-site/app.js` retains the latest whitelisted snapshot in `localStorage` and displays `"Last known status at <time>"` during backend outages.
