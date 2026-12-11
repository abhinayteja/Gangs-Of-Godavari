# Pushkara Darshan — VIP Booking Portal (Integrated with ICCC Rajahmundry)
**Competition Submission & Technical Architecture Documentation**

---

## 1. Executive Summary & Problem Statement

### The Problem
During the Godavari Pushkaralu (10 crore+ pilgrim gathering across the 9,918-meter Rajahmundry–Kovvuru riverfront), operational data is typically fragmented across four separate departments:
- **Police:** Monitors 400+ CCTV cameras
- **Irrigation:** Monitors river water levels
- **Traffic Police:** Monitors bridge/road closures and parking lots
- **Health Department:** Monitors medical aid posts and ambulances

Because no unified public system reflects real-time ground truth, pilgrims crowd into famous ghats (such as Kotilingala or Pushkar Main Ghat) while adjacent ghats remain nearly empty, causing bottlenecks, long wait times, and safety risks.

### The Solution
**Pushkara Darshan VIP Portal** treats the **Integrated Command & Control Centre (ICCC), Rajahmundry** as the **Single Source of Truth**. The portal never invents static availability—it mirrors Central Command telemetry in real time (`<1s` push via Server-Sent Events and Supabase Realtime, with 30-second ICCC synchronization), dynamically re-balances pilgrim load from `RED` ghats to nearby `GREEN` ghats, prevents slot overbooking with atomic locking, and works even in **no-internet** and **2G low-data** field conditions via offline HMAC-signed QR passes and a Progressive Web App (PWA) service worker.

---

## 2. System Architecture & Data Flow

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    ICCC CENTRAL COMMAND (RAJAHMUNDRY)                   │
│  400 CCTV Cameras • 20 Drones • IoT Water Sensors • Traffic Police API  │
│  Evaluates every 30s: Ghat Status (GREEN / YELLOW / ORANGE / RED)       │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ 30s Sync (/api/iccc/sync -> RTGS / Mock)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│             BACKEND & REALTIME LAYER (Next.js 14 + Supabase)            │
│  • PostgreSQL Tables: ghats, slots, bookings, parking_lots,             │
│    traffic_updates, sos_alerts (with SELECT ... FOR UPDATE lock RPC)    │
│  • Dual-Mode Store: Connects to Supabase Postgres/Realtime when env     │
│    vars are set, or runs standalone in-process ICCC engine locally       │
│  • Realtime Push: Supabase Realtime (postgres_changes) + SSE Stream     │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ <1 sec Live Push & REST APIs
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  VIP PILGRIM PORTAL & GATE VERIFICATION                 │
│  • Live 373-Ghat GIS Map & Situation Hero                               │
│  • 6-Step VIP Slot Booking (33 daily slots, 500 capacity/slot)          │
│  • Personalized Crowd-Aware & Wheelchair Routing                          │
│  • Offline HMAC-SHA256 QR Passes, 1-Tap SOS, Lost & Found, Admin Gate   │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Booking Load Feedback Loop
                                ▼
             ICCC automatically re-balances adjacent ghats
        (e.g., Ghat 12 RED 96% -> recommends Ghat 13 GREEN 38%)
```

---

## 3. Natural Visual Design System ("Godavari Natural Palette")

To keep the portal calm, dignified, high-contrast for outdoor sunlight, and culturally authentic for pilgrims of all ages (including 60+ senior citizens), the UI strictly avoids neon gradients or glassmorphism blur in favor of solid natural earth and river tones:

| Token | Hex Code | Usage |
| :--- | :--- | :--- |
| **Dawn Mist** | `#F5F1E8` | Page background (warm off-white, reduces glare) |
| **Temple Stone** | `#E8DDD0` | Card surfaces with solid `#D4C5B3` borders |
| **River Water** | `#2F6B6B` | Primary action buttons, route polylines, header brand accent |
| **River Water Hover** | `#264F4F` | Primary button hover state |
| **Sandstone Ghat** | `#C4A484` | Secondary buttons & `YELLOW` (60–79% Moderate) status |
| **Forest Green Safe** | `#3A6B4A` | `GREEN` (<60% Safe & Open) status & live ICCC pulse dot |
| **Terracotta Warning** | `#B87A4A` | `ORANGE` (80–95% Heavy Crowd) status |
| **Earth Red Danger** | `#8B3A3A` | `RED` (>95% At Capacity) status, road closures & 1-Tap SOS |
| **Ink Text** | `#23241F` | Primary typography (soft charcoal black) |
| **Accent Gold** | `#D4A76A` | Diya highlight & E-Bus map markers |

---

## 4. Key Features Implemented

### A. Live Situation Display (`/`)
- **Live Pilgrim Counter Hero:** Displays real-time total pilgrims across all **373 ghats** (formatted in Indian Lakhs, e.g., `2.3L+`), exact headcount, and a blinking green indicator (`Live from Central Command (ICCC): X sec ago`).
- **Smart Crowd Re-Balancer:** Automatically detects `RED` / `ORANGE` ghats and recommends the nearest `GREEN` alternative (e.g., **Ghat 12 Kotilingala Main Ghat** at `96% RED` → recommends **Ghat 13 Padmavathi Ghat** 200m away at `38% GREEN`) with a 1-click booking button.
- **Interactive 9,918m GIS Map (`RiverStretchMap`):** Plots all 373 ghats across the East (Rajahmundry/Dowleswaram) and West (Kovvuru) Godavari banks with sector filtering, zero external map-token dependency, and instant ghat inspection (crowd count, wait time, IoT water depth, toilet distance & queue, medical post distance).
- **Documentary Photography:** Features a calm 35mm dawn Godavari ghat photograph (`/images/godavari-dawn.jpg`), automatically hidden when **Low-Data 2G Mode** is enabled.

### B. 6-Step VIP Time Slot Booking (`/book`)
1. **Date & Pass Category:**
   - **Single VIP Pass** (`₹500`) — priority lane, 15 min bathing (1 person)
   - **Family Pass** (`₹2,000`) — shaded resting tent + priority lane (4 persons)
   - **Elderly / Wheelchair Pass** (`FREE`) — reserved step-free access + assistant (2 persons)
   - **NRI Dedicated Desk** (`₹1,500`) — fast-track desk & multilingual escort (1 person)
2. **Ghat Selection (Sorted `GREEN` First):** Always places the least-crowded `GREEN` ghats at the top using live ICCC percentages.
3. **33 Daily Time Slots:** Every 30 minutes from **3:30 AM to 8:00 PM** (`03:30`–`20:00`), default capacity **500 VIPs/slot/ghat**, showing live remaining seats.
4. **Pilgrim Identity (Privacy-Preserving):** Accepts 10-digit mobile + 12-digit Aadhaar. Aadhaar is **salted and hashed with HMAC-SHA256** on the server—raw Aadhaar is never stored. Enforces **1 VIP booking per Aadhaar per day** and **max 10 bookings per phone per day**.
5. **UPI Mock Payment & Atomic Lock:** Commits reservation with row-level concurrency protection to prevent overbooking even under simultaneous requests.
6. **Offline HMAC-SHA256 QR Pass:** Generates a cryptographically signed QR code (`qrcode.react`) expiring **slot end + 1 hour**, auto-cached in `localStorage` for offline gate scanning, with 1-tap WhatsApp sharing.

### C. 373 Live Ghats Grid (`/live`)
- Search by ghat name, sector, or number (`1–373`), filter by `GREEN` only or **Wheelchair Ramps**, and inspect live capacity, wait time, IoT water depth, toilet queue, and medical distance per ghat.

### D. Traffic, Parking & 200 E-Buses (`/traffic`)
- **5 Major Parking Lots:** Kovvuru Bridge West, Kotipalli Bus Stand & River, Kambala Cheruvu Multi-Tier, Bommuru NH-16 Mega Park, and Morampudi Junction with live occupancy bars and alternate `GREEN` parking recommendations.
- **Traffic Police Road Advisories:** Live `CLOSED` / `SLOW` / `OPEN` road alerts (e.g., Godavari Road-cum-Rail Bridge closure with bypass diversion).
- **200 Live E-Buses:** Plotted on the GIS map with loop codes and shuttle ETAs.
- **Vehicle Tow Warning Lookup:** Check any registration plate (e.g., `AP39GH1234` triggers sample camera tow alert).

### E. Personalized Safe & Wheelchair Routing (`/route`)
- **Inputs:** Start point (browser GPS or any of the 5 parking lots), target ghat (`1–373`), and need (`normal`, `wheelchair`, `elderly`, `family`, `women`).
- **3 Route Options:**
  - **Route A:** Fastest Direct Path
  - **Route B:** Least Crowded `GREEN` Corridor (avoids `RED` ghats, ICCC recommended)
  - **Route C:** Wheelchair & Elderly Ramp Route (step-free stone ramps + E-Cart shuttle)
- **On-Route Guidance:** `#2F6B6B` polyline rendered on the GIS map, turn-by-turn steps translated into **English, Telugu, Hindi, and Tamil**, **Web Speech API voice readout**, plus listed **Shade Pandal** and **RO Drinking Water / Medical** checkpoints.

### F. Pilgrim Safety, Offline Passes & Accessibility (`/my-bookings` & Global Header)
- **Offline VIP Passes & Download:** Cached in `localStorage` + PWA Service Worker (`public/sw.js`), with `.txt` offline ticket download and phone-number lookup.
- **1-Tap Medical SOS (`#sos`):** Captures GPS coordinates, sends an emergency alert to ICCC Medical Grid (`POST /api/sos`), and dispatches the nearest **Tier-1 Bike Ambulance** with ETA.
- **Family Group Tracking:** Track and share live GPS beacon status for up to **6 family members**.
- **Lost & Found (ICCC 400-CCTV AI Search):** Submit photo + clothing details (`POST /api/lost-found`) to query the 400-camera network and surface last-seen ghat and camera ID.
- **Multilingual & Inclusive Controls:**
  - **4 Languages:** English, Telugu (`తెలుగు`), Hindi (`हिन्दी`), Tamil (`தமிழ்`) with browser auto-detection.
  - **Big Button Mode:** Scales root typography (`20px`), enlarges all interactive buttons/inputs (`>=58px`), and simplifies top navigation for 60+ elderly pilgrims.
  - **Low-Data 2G Mode:** Strips photography to cut page payload on congested 2G networks.
  - **Voice Assistant:** Built-in Web Speech query dialog (`"Ghat 12 how crowded?"`).

### G. Central Command Admin & Gate QR Verifier (`/admin`)
- **PIN-Protected ICCC Override (`POST /api/admin/ghat`):** Command operators (demo PIN: `1947`) can adjust any ghat's crowd %, change VIP slot capacity, or emergency-close/reopen a ghat—immediately propagating to all connected users via SSE/Realtime.
- **Gate QR Scanner (`POST /api/bookings/verify`):** Validates the HMAC-SHA256 signature and `slot + 1hr` expiry window offline/at the ghat gate and rejects tampered or expired passes.

---

## 5. Technology Stack

- **Frontend:** Next.js 14.2.18 (App Router), React 18, TypeScript, Tailwind CSS 3.4, `lucide-react`, `qrcode.react`
- **Backend & Database:** Next.js Route Handlers (Node.js), PostgreSQL (`supabase/migrations/001_init.sql`), `@supabase/supabase-js` (Postgres + Realtime + `book_vip_slot` RPC)
- **Offline & PWA:** Custom Service Worker (`public/sw.js`), Web App Manifest (`public/manifest.json`), `localStorage` pass caching
- **Security:** Node `crypto` HMAC-SHA256 QR signing & constant-time signature verification (`crypto.timingSafeEqual`), salted Aadhaar hashing

---

## 6. Database Schema & API Reference

### Database Tables (`supabase/migrations/001_init.sql`)
1. `ghats` — 373 ghats with coordinates, stretch meter, capacity, live count, status, IoT water level, wait time, toilet/medical distances, accessibility flags.
2. `slots` — 33 daily 30-min slots per ghat (`UNIQUE(ghat_id, date, start_time)`).
3. `bookings` — Confirmed passes storing `aadhaar_hash` (never raw Aadhaar), `qr_code`, and `idx_one_booking_per_aadhaar_day`.
4. `parking_lots` — 5 regional parking hubs with capacity and shuttle ETA.
5. `traffic_updates` — Road closures and diversion advisories.
6. `sos_alerts` — Dispatched Tier-1 bike ambulance records.
7. `book_vip_slot(...)` — PL/pgSQL transactional function with `SELECT ... FOR UPDATE` row-level locking.

### REST & Realtime Endpoints
| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/situation/summary` | Homepage aggregate stats, sync age, featured Ghat 12 → 13 rebalance |
| `GET /api/ghats/live` | Live 373 ghats (filterable by `status`, `wheelchair`, `search`; `GREEN`-first sort) |
| `GET /api/slots?ghat_id=&date=` | 33 daily slots (`03:30`–`20:00`) with live remaining VIP seats |
| `POST /api/bookings` | Atomic slot reservation, Aadhaar anti-fraud check, HMAC QR generation |
| `GET /api/bookings?phone=` | Retrieve bookings by pilgrim phone number |
| `POST /api/bookings/verify` | Verify HMAC-SHA256 QR signature & expiration at ghat entry gate |
| `GET /api/parking/live` | 5 parking lots + recommended alternate lot + 200 e-buses telemetry |
| `GET /api/traffic/live?plate=` | Road closures + vehicle tow-warning lookup |
| `POST /api/routes/personalized` | 3 crowd-aware & wheelchair-accessible routes with multilingual steps |
| `POST /api/sos` | Dispatch Tier-1 bike ambulance with GPS & nearest ghat |
| `POST /api/lost-found` | Query 400-CCTV Lost & Found AI matching |
| `POST /api/admin/ghat` | PIN-protected Central Command ghat occupancy/closure/capacity override |
| `GET /POST /api/iccc/sync` | 30-second Central Command sync worker (RTGS API or simulator) |
| `GET /api/iccc/stream` | Server-Sent Events stream for `<1s` live UI updates |

---

## 7. Security & Anti-Fraud Controls

1. **Zero Raw Aadhaar Storage:** Aadhaar numbers are immediately transformed via HMAC-SHA256 (`hashAadhaar`) before storage or indexing.
2. **1-Booking-Per-Aadhaar-Per-Day Rule:** Prevents tout hoarding and black-market VIP pass scalping.
3. **Phone Rate Limiting:** Caps reservations at 10 bookings per mobile number per day.
4. **Atomic Concurrency Lock:** Prevents overselling a 500-seat slot during flash traffic spikes.
5. **Tamper-Proof Offline QR:** Every QR payload is HMAC-SHA256 signed and expires 1 hour after the slot ends; any single-character modification fails verification with HTTP `422`.

---

## 8. Setup, Deployment & Verification

### Local Setup
```bash
# 1. Install dependencies
npm install

# 2. Optional: configure Supabase & RTGS API keys in .env.local
cp .env.example .env.local

# 3. Run development server
npm run dev
```

### Production Build & Verification Results
- **TypeScript & Build Check:** `npx tsc --noEmit` and `npm run build` compiled cleanly with 0 TypeScript errors across all 14 routes and 12 API handlers.
- **Automated Verification (`node scripts/verify-api.mjs`):**
  - Verified 373 live ghats sorted `GREEN` first and Ghat 12 → Ghat 13 smart re-balancing.
  - Verified 33 daily time slots (`03:30`–`20:00`).
  - Verified atomic booking, duplicate-Aadhaar rejection (`409`), valid QR verification (`200`), and tampered QR rejection (`422`).
  - Verified concurrent booking race protection (`5/5` remaining seats succeeded, `25` excess requests rejected cleanly with `409`).
  - Verified parking, tow lookup, 3-option wheelchair routing, SOS dispatch, and Lost & Found CCTV matching.

---

## 9. 2-Minute Competition Demo Script

1. **Open `/`:** Show live pilgrim count updating from Central Command (`ICCC`) and the 373-ghat natural-graded map.
2. **Re-Balance Demo:** Point out **Ghat 12 (`RED`, 96% full)** and click **"Book Recommended GREEN Ghat (Ghat 13)"** (200m away, `38% GREEN`).
3. **Book VIP Slot (`/book`):** Select **Elderly/Wheelchair (FREE)** or **Single (₹500)** → choose **4:30 AM** → enter details → generate offline **HMAC QR pass**.
4. **Traffic & Parking (`/traffic`):** Show **Kovvuru Lot (84% ORANGE)** recommending **Bommuru Mega Park (42% GREEN)** + **E-Bus ETA 3 min** + plate `AP39GH1234` tow alert.
5. **Personalized Route (`/route`):** Select **Wheelchair (Ramps Only)** from parking to Ghat 13 and click **Speak Route** in Telugu (`తెలుగు`).
6. **Offline Pass & SOS (`/my-bookings`) & Gate Scan (`/admin`):** Show cached QR pass, trigger **1-Tap SOS** bike ambulance dispatch, and verify the QR signature on `/admin`.
