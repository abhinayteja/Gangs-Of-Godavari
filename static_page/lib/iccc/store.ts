import {
  BOOKING_TYPE_CONFIG,
  computeStatusFromPct,
  getDailySlotTemplates,
} from "./constants";
import {
  attachRebalanceSuggestions,
  generateEBuses,
  generateLiveGhats,
  generateParking,
  generateTraffic,
  stepICCCSimulation,
} from "./mockGenerator";
import type {
  BookingRecord,
  BookingType,
  ControlPanelAdvisory,
  CrowdStatus,
  EBus,
  Ghat,
  LostFoundResult,
  ParkingLot,
  PersonalizedRoute,
  RouteNeed,
  RoutePoint,
  SituationSummary,
  SOSAlert,
  TimeSlot,
  TrafficUpdate,
} from "./types";
import {
  computeSlotExpiryISO,
  hashAadhaar,
  signQRPayload,
} from "@/lib/security/crypto";
import { getSupabaseServerClient } from "@/lib/supabase/client";

interface ICCCStoreState {
  ghats: Ghat[];
  parking: ParkingLot[];
  traffic: TrafficUpdate[];
  buses: EBus[];
  slotBookings: Map<string, number>; // `${ghatId}:${date}:${startTime}` -> vip_booked
  slotCapacityOverrides: Map<number, number>; // ghatId -> vip_capacity
  bookings: BookingRecord[];
  aadhaarDayIndex: Set<string>; // `${aadhaarHash}:${date}`
  phoneDayCount: Map<string, number>; // `${phone}:${date}`
  sosAlerts: SOSAlert[];
  advisories: ControlPanelAdvisory[];
  waterSafetyStatus: string;
  mainPanelRebalance: SituationSummary["featured_rebalance"] | null;
  hasControlPanelSync: boolean;
  lastSyncedAt: string;
  icccSource: "ICCC_RTGS_LIVE" | "ICCC_SIMULATOR";
  listeners: Set<() => void>;
}

const globalForStore = globalThis as unknown as {
  __pushkaraICCCStore?: ICCCStoreState;
};

function initStore(): ICCCStoreState {
  const now = new Date();
  const parking = generateParking(now);
  return {
    ghats: generateLiveGhats(now),
    parking,
    traffic: generateTraffic(now),
    buses: generateEBuses(parking),
    slotBookings: new Map(),
    slotCapacityOverrides: new Map(),
    bookings: [],
    aadhaarDayIndex: new Set(),
    phoneDayCount: new Map(),
    sosAlerts: [],
    advisories: [],
    waterSafetyStatus: "Safe (1.1m – 1.55m depth, IoT buoys active)",
    mainPanelRebalance: null,
    hasControlPanelSync: false,
    lastSyncedAt: now.toISOString(),
    icccSource: "ICCC_SIMULATOR",
    listeners: new Set(),
  };
}

export function getStore(): ICCCStoreState {
  if (!globalForStore.__pushkaraICCCStore) {
    globalForStore.__pushkaraICCCStore = initStore();
  }
  return globalForStore.__pushkaraICCCStore;
}

export function subscribeStore(listener: () => void): () => void {
  const store = getStore();
  store.listeners.add(listener);
  return () => {
    store.listeners.delete(listener);
  };
}

function notifyListeners() {
  const store = getStore();
  store.listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  });
}

/**
 * Auto-syncs if >30s elapsed since last Central Command pulse.
 */
export function ensureFreshICCCData() {
  const store = getStore();
  if (store.hasControlPanelSync) {
    return;
  }
  const elapsedMs = Date.now() - new Date(store.lastSyncedAt).getTime();
  if (elapsedMs >= 30_000) {
    const stepped = stepICCCSimulation(store.ghats, store.parking, store.buses);
    store.ghats = stepped.ghats;
    store.parking = stepped.parking;
    store.buses = stepped.buses;
    store.lastSyncedAt = stepped.syncedAt;
    notifyListeners();
  }
}

export interface MainPanelPushPayload {
  source?: string;
  synced_at?: string;
  water_safety_status?: string;
  ghats?: Array<{
    ghat_id: number;
    name?: string;
    occupancy_pct: number;
    current_count: number;
    status: CrowdStatus;
    wait_time_min: number;
    water_level?: number;
    is_closed?: boolean;
    suggested_ghat_id?: number | null;
    last_updated?: string;
  }>;
  featured_rebalance?: SituationSummary["featured_rebalance"] | null;
  traffic_updates?: Array<{
    id: number;
    road_name: string;
    status: "OPEN" | "SLOW" | "CLOSED";
    message: string;
    divert_to: string;
    updated_at: string;
  }>;
  advisories?: ControlPanelAdvisory[];
}

/**
 * Applies calculated data pushed directly from the DRISHTI Main Control Panel
 * and notifies all connected User Website SSE listeners immediately.
 */
export function applyControlPanelPush(payload: MainPanelPushPayload): {
  syncedAt: string;
  ghatsUpdated: number;
} {
  const store = getStore();
  const nowIso = payload.synced_at || new Date().toISOString();

  if (Array.isArray(payload.ghats) && payload.ghats.length > 0) {
    const incomingMap = new Map(payload.ghats.map((g) => [Number(g.ghat_id), g]));
    const updatedList = store.ghats.map((g) => {
      const inc = incomingMap.get(g.id);
      if (!inc) return g;
      const pct = Math.max(0, Math.min(100, Math.round(inc.occupancy_pct)));
      return {
        ...g,
        current_count: inc.current_count,
        occupancy_pct: pct,
        status: inc.status || computeStatusFromPct(pct),
        wait_time_min: inc.wait_time_min ?? g.wait_time_min,
        water_level: typeof inc.water_level === "number" ? inc.water_level : g.water_level,
        is_closed: typeof inc.is_closed === "boolean" ? inc.is_closed : g.is_closed,
        last_updated: inc.last_updated || nowIso,
      };
    });
    store.ghats = attachRebalanceSuggestions(updatedList).map((g) => {
      const inc = incomingMap.get(g.id);
      if (inc && inc.suggested_ghat_id) {
        const sug = updatedList.find((x) => x.id === inc.suggested_ghat_id);
        return {
          ...g,
          suggested_ghat_id: inc.suggested_ghat_id,
          suggested_ghat_name: sug?.name ?? g.suggested_ghat_name,
        };
      }
      return g;
    });
  }

  if (Array.isArray(payload.traffic_updates) && payload.traffic_updates.length > 0) {
    store.traffic = payload.traffic_updates.map((t) => ({
      id: t.id,
      road_name: t.road_name,
      status: t.status,
      message: t.message,
      divert_to: t.divert_to,
      updated_at: t.updated_at || nowIso,
    }));
  }

  if (typeof payload.water_safety_status === "string" && payload.water_safety_status) {
    store.waterSafetyStatus = payload.water_safety_status;
  }

  if (Array.isArray(payload.advisories)) {
    store.advisories = payload.advisories;
  }

  store.mainPanelRebalance = payload.featured_rebalance ?? null;
  store.hasControlPanelSync = true;
  store.lastSyncedAt = nowIso;
  store.icccSource = "ICCC_RTGS_LIVE";
  notifyListeners();

  return {
    syncedAt: nowIso,
    ghatsUpdated: payload.ghats?.length ?? 0,
  };
}

/**
 * Explicit Central Command sync worker:
 * 1) Pulls calculated feed from DRISHTI Main Panel (`MAIN_PANEL_API_URL` or local :8000)
 * 2) Falls back to ICCC_API_URL if configured, else steps local simulator.
 */
export async function syncWithCentralCommand(): Promise<{
  source: "ICCC_RTGS_LIVE" | "ICCC_SIMULATOR";
  syncedAt: string;
  ghatsUpdated: number;
  supabaseSynced: boolean;
}> {
  const store = getStore();
  let usedRealApi = false;

  const mainPanelUrl =
    process.env.MAIN_PANEL_API_URL || "http://127.0.0.1:8000/api/public/iccc-feed";
  try {
    const res = await fetch(mainPanelUrl, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (res.ok) {
      const payload = (await res.json()) as MainPanelPushPayload;
      if (Array.isArray(payload.ghats) && payload.ghats.length > 0) {
        applyControlPanelPush(payload);
        usedRealApi = true;
      }
    }
  } catch {
    // Main panel unavailable; try optional RTGS or simulator
  }

  if (!usedRealApi && process.env.ICCC_API_URL && process.env.ICCC_API_KEY) {
    try {
      const res = await fetch(process.env.ICCC_API_URL, {
        headers: {
          "x-api-key": process.env.ICCC_API_KEY,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const data = (await res.json()) as Array<{
          ghat_id: number;
          crowd_count: number;
          water_level_cm?: number;
          last_updated?: string;
        }>;
        if (Array.isArray(data) && data.length > 0) {
          const mapById = new Map(data.map((d) => [d.ghat_id, d]));
          const nowIso = new Date().toISOString();
          store.ghats = attachRebalanceSuggestions(
            store.ghats.map((g) => {
              const incoming = mapById.get(g.id);
              if (!incoming) return g;
              const pct = Math.min(
                100,
                Math.round((incoming.crowd_count / g.total_capacity) * 100)
              );
              const status = computeStatusFromPct(pct);
              return {
                ...g,
                current_count: incoming.crowd_count,
                occupancy_pct: pct,
                status,
                water_level: incoming.water_level_cm
                  ? Number((incoming.water_level_cm / 100).toFixed(2))
                  : g.water_level,
                last_updated: incoming.last_updated || nowIso,
              };
            })
          );
          store.lastSyncedAt = nowIso;
          store.icccSource = "ICCC_RTGS_LIVE";
          usedRealApi = true;
        }
      }
    } catch {
      // Fallback gracefully to ICCC simulator
    }
  }

  if (!usedRealApi) {
    const stepped = stepICCCSimulation(store.ghats, store.parking, store.buses);
    store.ghats = stepped.ghats;
    store.parking = stepped.parking;
    store.buses = stepped.buses;
    store.lastSyncedAt = stepped.syncedAt;
    store.icccSource = "ICCC_SIMULATOR";
  }

  let supabaseSynced = false;
  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      await supabase.from("ghats").upsert(
        store.ghats.map((g) => ({
          id: g.id,
          name: g.name,
          sector: g.sector,
          stretch_meter: g.stretch_meter,
          lat: g.lat,
          lng: g.lng,
          total_capacity: g.total_capacity,
          current_count: g.current_count,
          status: g.status,
          water_level: g.water_level,
          wait_time_min: g.wait_time_min,
          toilet_distance_m: g.toilet_distance_m,
          toilet_queue_min: g.toilet_queue_min,
          medical_distance_m: g.medical_distance_m,
          wheelchair_accessible: g.wheelchair_accessible,
          shade_available: g.shade_available,
          is_closed: g.is_closed,
          last_updated: g.last_updated,
        })),
        { onConflict: "id" }
      );
      await supabase.from("parking_lots").upsert(
        store.parking.map((p) => ({
          id: p.id,
          name: p.name,
          lat: p.lat,
          lng: p.lng,
          total_capacity: p.total_capacity,
          occupied: p.occupied,
          status: p.status,
          shuttle_eta_min: p.shuttle_eta_min,
          last_updated: p.last_updated,
        })),
        { onConflict: "id" }
      );
      supabaseSynced = true;
    } catch {
      supabaseSynced = false;
    }
  }

  notifyListeners();
  return {
    source: store.icccSource,
    syncedAt: store.lastSyncedAt,
    ghatsUpdated: store.ghats.length,
    supabaseSynced,
  };
}

export function getLiveGhats(): Ghat[] {
  ensureFreshICCCData();
  return getStore().ghats;
}

export function getSlotsForGhat(ghatId: number, date: string): TimeSlot[] {
  const store = getStore();
  const ghat = store.ghats.find((g) => g.id === ghatId);
  const templates = getDailySlotTemplates();
  const capacity = store.slotCapacityOverrides.get(ghatId) ?? 500;

  return templates.map((tpl) => {
    const key = `${ghatId}:${date}:${tpl.start_time}`;
    // Seed realistic base occupancy for morning peak slots (05:00-08:30)
    if (!store.slotBookings.has(key)) {
      const isPeak =
        tpl.start_time >= "05:00" && tpl.start_time <= "08:30";
      const seededBooked =
        ghat?.status === "RED" && isPeak
          ? Math.min(capacity, 420 + ((ghatId + tpl.index) % 70))
          : isPeak
          ? 120 + ((ghatId * 13 + tpl.index * 7) % 180)
          : 25 + ((ghatId * 7 + tpl.index * 5) % 90);
      store.slotBookings.set(key, seededBooked);
    }

    const booked = store.slotBookings.get(key) ?? 0;
    const isClosed = Boolean(ghat?.is_closed);
    return {
      id: key,
      ghat_id: ghatId,
      date,
      start_time: tpl.start_time,
      end_time: tpl.end_time,
      label: tpl.label,
      vip_capacity: capacity,
      vip_booked: booked,
      available: isClosed ? 0 : Math.max(0, capacity - booked),
      is_closed: isClosed,
    };
  });
}

export interface CreateBookingInput {
  user_phone: string;
  ghat_id: number;
  booking_date: string;
  start_time: string;
  booking_type: BookingType;
  aadhaar_number: string;
  bypass_aadhaar_uniqueness?: boolean; // Only for stress test or family multi-check if needed
}

export class BookingError extends Error {
  code: string;
  statusCode: number;
  suggestedGhat?: { id: number; name: string; status: string; occupancy_pct: number };

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    suggestedGhat?: { id: number; name: string; status: string; occupancy_pct: number }
  ) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.suggestedGhat = suggestedGhat;
  }
}

/**
 * Atomic booking handler with synchronous row-level locking semantics (matches Postgres SELECT FOR UPDATE).
 * Enforces:
 * 1. Ghat open check
 * 2. Capacity check (prevents overbooking when 500 concurrent requests hit same slot)
 * 3. 1 booking per Aadhaar hash per day
 * 4. Max 10 bookings per phone per day
 * 5. HMAC-SHA256 signed offline QR expiring slot end + 1 hour
 */
export function createBookingAtomic(input: CreateBookingInput): BookingRecord {
  const store = getStore();
  const ghat = store.ghats.find((g) => g.id === input.ghat_id);
  if (!ghat) {
    throw new BookingError("GHAT_NOT_FOUND", "Selected ghat does not exist", 404);
  }
  if (ghat.is_closed) {
    const suggestion = ghat.suggested_ghat_id
      ? store.ghats.find((x) => x.id === ghat.suggested_ghat_id)
      : store.ghats.find((x) => x.status === "GREEN" && !x.is_closed);
    throw new BookingError(
      "GHAT_CLOSED",
      `Ghat ${ghat.id} (${ghat.name}) is temporarily closed by Central Command.`,
      409,
      suggestion
        ? {
            id: suggestion.id,
            name: suggestion.name,
            status: suggestion.status,
            occupancy_pct: suggestion.occupancy_pct,
          }
        : undefined
    );
  }

  const normalizedPhone = input.user_phone.replace(/\s+/g, "");
  if (!/^\+?[0-9]{10,13}$/.test(normalizedPhone)) {
    throw new BookingError("INVALID_PHONE", "Enter a valid 10-digit mobile number", 400);
  }

  const aadhaarHash = hashAadhaar(input.aadhaar_number);
  const aadhaarKey = `${aadhaarHash}:${input.booking_date}`;
  if (!input.bypass_aadhaar_uniqueness && store.aadhaarDayIndex.has(aadhaarKey)) {
    throw new BookingError(
      "AADHAAR_DUPLICATE_DAY",
      "Only 1 VIP booking per Aadhaar per day is permitted under ICCC anti-fraud policy.",
      409
    );
  }

  const phoneKey = `${normalizedPhone}:${input.booking_date}`;
  const currentPhoneCount = store.phoneDayCount.get(phoneKey) ?? 0;
  if (currentPhoneCount >= 10) {
    throw new BookingError(
      "PHONE_RATE_LIMIT",
      "Maximum 10 VIP bookings per phone number per day exceeded.",
      429
    );
  }

  // Ensure slot map is initialized
  const slots = getSlotsForGhat(input.ghat_id, input.booking_date);
  const targetSlot = slots.find((s) => s.start_time === input.start_time);
  if (!targetSlot) {
    throw new BookingError("SLOT_NOT_FOUND", "Selected 30-min slot not found", 404);
  }

  const config = BOOKING_TYPE_CONFIG[input.booking_type];
  if (!config) {
    throw new BookingError("INVALID_BOOKING_TYPE", "Unsupported booking type", 400);
  }

  const slotKey = targetSlot.id;
  const currentBooked = store.slotBookings.get(slotKey) ?? 0;
  if (currentBooked + config.persons > targetSlot.vip_capacity) {
    const suggestion = ghat.suggested_ghat_id
      ? store.ghats.find((x) => x.id === ghat.suggested_ghat_id)
      : store.ghats.find((x) => x.status === "GREEN" && !x.is_closed);
    throw new BookingError(
      "SLOT_FULL",
      `Slot ${targetSlot.label} at ${ghat.name} is full (${currentBooked}/${targetSlot.vip_capacity}).`,
      409,
      suggestion
        ? {
            id: suggestion.id,
            name: suggestion.name,
            status: suggestion.status,
            occupancy_pct: suggestion.occupancy_pct,
          }
        : undefined
    );
  }

  // Commit atomic reservation
  store.slotBookings.set(slotKey, currentBooked + config.persons);
  store.aadhaarDayIndex.add(aadhaarKey);
  store.phoneDayCount.set(phoneKey, currentPhoneCount + 1);

  // Also feed back VIP load into ICCC ghat live count (load balancer feedback loop!)
  const newGhatCount = Math.min(ghat.total_capacity, ghat.current_count + config.persons);
  ghat.current_count = newGhatCount;
  ghat.occupancy_pct = Math.round((newGhatCount / ghat.total_capacity) * 100);
  ghat.status = computeStatusFromPct(ghat.occupancy_pct);

  const nowIso = new Date().toISOString();
  const expiresAt = computeSlotExpiryISO(input.booking_date, targetSlot.end_time);
  const ref = `PSK-${input.booking_date.replace(/-/g, "").slice(4)}-${String(
    input.ghat_id
  ).padStart(3, "0")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const qrToken = signQRPayload({
    v: 1,
    ref,
    ghat_id: ghat.id,
    ghat_name: ghat.name,
    date: input.booking_date,
    start_time: targetSlot.start_time,
    end_time: targetSlot.end_time,
    type: input.booking_type,
    persons: config.persons,
    expires_at: expiresAt,
    issued_at: nowIso,
  });

  const record: BookingRecord = {
    id: crypto.randomUUID(),
    booking_ref: ref,
    user_phone: normalizedPhone,
    ghat_id: ghat.id,
    ghat_name: ghat.name,
    slot_id: slotKey,
    booking_date: input.booking_date,
    start_time: targetSlot.start_time,
    end_time: targetSlot.end_time,
    booking_type: input.booking_type,
    persons: config.persons,
    amount_inr: config.priceInr,
    qr_code: qrToken,
    status: "CONFIRMED",
    aadhaar_hash: aadhaarHash,
    created_at: nowIso,
    expires_at: expiresAt,
  };

  store.bookings.unshift(record);
  notifyListeners();
  return record;
}

export function getBookingsByPhone(phone?: string): BookingRecord[] {
  const store = getStore();
  if (!phone) return store.bookings.slice(0, 25);
  const normalized = phone.replace(/\s+/g, "");
  return store.bookings.filter((b) => b.user_phone.includes(normalized));
}

export function getParkingLots(): ParkingLot[] {
  ensureFreshICCCData();
  return getStore().parking;
}

export function getTrafficUpdates(): TrafficUpdate[] {
  return getStore().traffic;
}

export function getEBuses(): EBus[] {
  ensureFreshICCCData();
  return getStore().buses;
}

export function getSituationSummary(): SituationSummary {
  ensureFreshICCCData();
  const store = getStore();
  let totalPilgrims = 0;
  let green = 0;
  let yellow = 0;
  let orange = 0;
  let red = 0;
  let waitSum = 0;

  for (const g of store.ghats) {
    totalPilgrims += g.current_count;
    waitSum += g.wait_time_min;
    if (g.status === "GREEN") green++;
    else if (g.status === "YELLOW") yellow++;
    else if (g.status === "ORANGE") orange++;
    else red++;
  }

  const g12 = store.ghats.find((g) => g.id === 12);
  const g13 = store.ghats.find((g) => g.id === 13);

  const featuredRebalance = store.hasControlPanelSync
    ? store.mainPanelRebalance
    : g12 && g13 && (g12.status === "RED" || g12.status === "ORANGE")
    ? {
        crowded_ghat_id: g12.id,
        crowded_ghat_name: g12.name,
        crowded_pct: g12.occupancy_pct,
        crowded_wait_min: g12.wait_time_min,
        suggested_ghat_id: g13.id,
        suggested_ghat_name: g13.name,
        suggested_pct: g13.occupancy_pct,
        distance_m: Math.max(150, Math.abs(g13.stretch_meter - g12.stretch_meter) * 7),
      }
    : null;

  const secondsSinceSync = Math.max(
    0,
    Math.round((Date.now() - new Date(store.lastSyncedAt).getTime()) / 1000)
  );

  return {
    total_pilgrims_at_ghats: totalPilgrims,
    total_ghats: store.ghats.length,
    green_count: green,
    yellow_count: yellow,
    orange_count: orange,
    red_count: red,
    avg_wait_min: Math.round(waitSum / store.ghats.length),
    water_safety_status: store.waterSafetyStatus,
    iccc_source: store.icccSource,
    last_synced_at: store.lastSyncedAt,
    seconds_since_sync: secondsSinceSync,
    demo_data: true,
    advisories: store.advisories,
    featured_rebalance: featuredRebalance,
  };
}

/**
 * Computes 3 personalized routes (A: Fastest, B: Least Crowded GREEN Recommended, C: Wheelchair ramps only)
 * using start coordinates / parking lot, target ghat, and live ICCC crowd zones.
 */
export function computePersonalizedRoutes(params: {
  fromLat: number;
  fromLng: number;
  fromLabel: string;
  toGhatId: number;
  need: RouteNeed;
}): {
  targetGhat: Ghat;
  alternateGhat: Ghat | null;
  routes: PersonalizedRoute[];
} {
  const store = getStore();
  const targetGhat =
    store.ghats.find((g) => g.id === params.toGhatId) ?? store.ghats[12];
  const alternateGhat =
    targetGhat.status === "RED" && targetGhat.suggested_ghat_id
      ? store.ghats.find((g) => xId(g, targetGhat.suggested_ghat_id!)) ?? null
      : null;

  const dest = alternateGhat && params.need !== "normal" ? alternateGhat : targetGhat;

  const midLat = (params.fromLat + dest.lat) / 2;
  const midLng = (params.fromLng + dest.lng) / 2;

  const polyA: RoutePoint[] = [
    { lat: params.fromLat, lng: params.fromLng, label: params.fromLabel },
    { lat: midLat - 0.002, lng: midLng + 0.002, label: "Riverfront Main Road" },
    { lat: dest.lat, lng: dest.lng, label: `Ghat ${dest.id} (${dest.name})` },
  ];

  const polyB: RoutePoint[] = [
    { lat: params.fromLat, lng: params.fromLng, label: params.fromLabel },
    { lat: midLat + 0.004, lng: midLng + 0.007, label: "Inland Shaded Corridor" },
    { lat: dest.lat + 0.002, lng: dest.lng + 0.004, label: "GREEN Sector Entry Gate" },
    { lat: dest.lat, lng: dest.lng, label: `Ghat ${dest.id} (${dest.name})` },
  ];

  const polyC: RoutePoint[] = [
    { lat: params.fromLat, lng: params.fromLng, label: params.fromLabel },
    { lat: midLat + 0.003, lng: midLng + 0.009, label: "E-Cart Ramp Drop Point" },
    { lat: dest.lat + 0.001, lng: dest.lng + 0.002, label: "Step-Free Stone Ramp" },
    { lat: dest.lat, lng: dest.lng, label: `Ghat ${dest.id} Wheelchair Bay` },
  ];

  const isMobilityPriority =
    params.need === "wheelchair" || params.need === "elderly";

  const routes: PersonalizedRoute[] = [
    {
      id: "A",
      title: "Route A: Fastest Direct Path",
      badge: "Shortest distance • Moderate crowd",
      recommended: false,
      duration_min: 10,
      distance_m: 1450,
      crowd_status: "YELLOW",
      wheelchair_friendly: false,
      avoids_red_ghats: false,
      polyline: polyA,
      steps: [
        {
          instruction_en: `Start from ${params.fromLabel} toward Riverfront Road`,
          instruction_te: `${params.fromLabel} నుండి రివర్‌ఫ్రంట్ రోడ్డు వైపు వెళ్ళండి`,
          instruction_hi: `${params.fromLabel} से रिवरफ्रंट रोड की ओर चलें`,
          instruction_ta: `${params.fromLabel} இலிருந்து ஆற்றங்கரை சாலை நோக்கி செல்லவும்`,
          distance_m: 450,
        },
        {
          instruction_en: "Pass Kotilingala Outer Gate (expect moderate queue)",
          instruction_te: "కోటిలింగాల ఔటర్ గేట్ దాటండి (మధ్యస్థ రద్దీ)",
          instruction_hi: "कोटिलिंगाला बाहरी द्वार से गुजरें (मध्यम भीड़)",
          instruction_ta: "கோட்டிலிங்காலா வெளி நுழைவாயிலைக் கடக்கவும்",
          distance_m: 650,
        },
        {
          instruction_en: `Arrive at Ghat ${dest.id} (${dest.name}) North Steps`,
          instruction_te: `ఘాట్ ${dest.id} (${dest.name}) ఉత్తర మెట్ల వద్దకు చేరుకోండి`,
          instruction_hi: `घाट ${dest.id} (${dest.name}) उत्तरी सीढ़ियों पर पहुंचें`,
          instruction_ta: `காட் ${dest.id} (${dest.name}) வடக்கு படிக்கட்டுகளை அடையவும்`,
          distance_m: 350,
        },
      ],
      shade_points: ["Kambala Cheruvu Pandal (400m)", "Riverfront Canopy (1.1km)"],
      water_points: ["RO Counter #4", "Temple Tank Drinking Booth #9"],
    },
    {
      id: "B",
      title: "Route B: Least Crowded GREEN Corridor",
      badge: isMobilityPriority ? "Avoids RED zones" : "RECOMMENDED BY ICCC",
      recommended: !isMobilityPriority,
      duration_min: 15,
      distance_m: 1920,
      crowd_status: "GREEN",
      wheelchair_friendly: true,
      avoids_red_ghats: true,
      polyline: polyB,
      steps: [
        {
          instruction_en: `Exit ${params.fromLabel} onto Inland Shaded Corridor (avoids RED Ghat 12)`,
          instruction_te: `${params.fromLabel} నుండి నీడ కారిడార్‌లోకి వెళ్ళండి (రెడ్ జోన్ ఘాట్ 12 ను తప్పిస్తుంది)`,
          instruction_hi: `${params.fromLabel} से छायादार कॉरिडोर पर जाएं (रेड ज़ोन घाट 12 से बचें)`,
          instruction_ta: `${params.fromLabel} இலிருந்து நிழல் வழித்தடத்தில் செல்லவும் (சிவப்பு மண்டலம் தவிர்க்கவும்)`,
          distance_m: 720,
        },
        {
          instruction_en: "Walk under continuous bamboo cooling pandals with RO water points",
          instruction_te: "చల్లని పందిళ్ళ కింద మరియు తాగునీటి కేంద్రాల మీదుగా నడవండి",
          instruction_hi: "ठंडे पंडालों और पेयजल केंद्रों के नीचे से चलें",
          instruction_ta: "குளிர்ந்த பந்தல்கள் மற்றும் குடிநீர் மையங்கள் வழியாக நடக்கவும்",
          distance_m: 820,
        },
        {
          instruction_en: `Enter Ghat ${dest.id} (${dest.name}) GREEN VIP Lane`,
          instruction_te: `ఘాట్ ${dest.id} (${dest.name}) గ్రీన్ VIP లేన్‌లోకి ప్రవేశించండి`,
          instruction_hi: `घाट ${dest.id} (${dest.name}) ग्रीन VIP लेन में प्रवेश करें`,
          instruction_ta: `காட் ${dest.id} (${dest.name}) பச்சை VIP பாதையில் நுழையவும்`,
          distance_m: 380,
        },
      ],
      shade_points: [
        "100% Shaded Bamboo Pandal (0.3km – 1.6km)",
        "Misting Cooling Tunnel at Gate 13",
      ],
      water_points: [
        "RO Booth #11 (300m)",
        "ORS & Buttermilk Seva Tent (900m)",
        "Medical Aid Post #3 (1.4km)",
      ],
    },
    {
      id: "C",
      title: "Route C: Wheelchair & Elderly Ramp Route",
      badge: isMobilityPriority ? "RECOMMENDED • Ramps Only" : "Step-free • E-Cart assisted",
      recommended: isMobilityPriority,
      duration_min: 14,
      distance_m: 1780,
      crowd_status: "GREEN",
      wheelchair_friendly: true,
      avoids_red_ghats: true,
      polyline: polyC,
      steps: [
        {
          instruction_en: `Board free E-Cart shuttle at ${params.fromLabel} Accessibility Bay`,
          instruction_te: `${params.fromLabel} వద్ద ఉచిత E-కార్ట్ షటిల్ ఎక్కండి (మెట్లు లేవు)`,
          instruction_hi: `${params.fromLabel} पर निःशुल्क ई-कार्ट शटल लें (कोई सीढ़ी नहीं)`,
          instruction_ta: `${params.fromLabel} இல் இலவச மின்-வண்டியில் ஏறவும் (படிகள் இல்லை)`,
          distance_m: 980,
        },
        {
          instruction_en: "Alight at Step-Free Stone Ramp (1:12 gentle gradient, volunteer desk)",
          instruction_te: "మెట్లు లేని రాతి ర్యాంప్ వద్ద దిగండి (వాలంటీర్ సహాయం సిద్ధంగా ఉంటుంది)",
          instruction_hi: "बिना सीढ़ी वाले पत्थर के रैंप पर उतरें (स्वयंसेवक सहायता उपलब्ध)",
          instruction_ta: "படி இல்லாத சாய்வு தளத்தில் இறங்கவும் (தன்னார்வலர் உதவி உண்டு)",
          distance_m: 520,
        },
        {
          instruction_en: `Reach Ghat ${dest.id} Assisted Bathing Platform`,
          instruction_te: `ఘాట్ ${dest.id} ప్రత్యేక స్నాన ఘట్టానికి చేరుకోండి`,
          instruction_hi: `घाट ${dest.id} सहायता प्राप्त स्नान मंच पर पहुंचें`,
          instruction_ta: `காட் ${dest.id} உதவி குளியல் மேடையை அடையவும்`,
          distance_m: 280,
        },
      ],
      shade_points: [
        "Covered E-Cart Boarding Shelter",
        "Senior Citizen Resting Pavilion (Fans + Seating)",
      ],
      water_points: [
        "Accessible Water Dispenser (80cm height)",
        "Tier-1 Ambulance & Wheelchair Nurse Bay (50m)",
      ],
    },
  ];

  return { targetGhat, alternateGhat, routes };
}

function xId(g: Ghat, id: number): boolean {
  return g.id === id;
}

export function dispatchSOSAlert(input: {
  user_phone: string;
  lat: number;
  lng: number;
}): SOSAlert {
  const store = getStore();
  // Find nearest ghat
  let nearest = store.ghats[0];
  let bestDist = Number.MAX_VALUE;
  for (const g of store.ghats) {
    const d = Math.hypot(g.lat - input.lat, g.lng - input.lng);
    if (d < bestDist) {
      bestDist = d;
      nearest = g;
    }
  }

  const alert: SOSAlert = {
    id: `SOS-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    user_phone: input.user_phone || "Anonymous Pilgrim",
    lat: input.lat,
    lng: input.lng,
    nearest_ghat_id: nearest.id,
    nearest_ghat_name: nearest.name,
    assigned_unit: `Tier-1 Bike Ambulance #${(nearest.id % 24) + 1} (ICCC Medical Grid)`,
    eta_min: 3,
    status: "DISPATCHED",
    created_at: new Date().toISOString(),
  };

  store.sosAlerts.unshift(alert);

  // Forward SOS alert to DRISHTI Main Panel Command (non-blocking)
  const baseUrl = (process.env.MAIN_PANEL_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
  const mainGhatId =
    nearest.id === 1 ? "ghat3" : nearest.id === 2 ? "ghat5" : nearest.id === 3 ? "ghat2" : nearest.id === 4 ? "ghat4" : "ghat1";
  fetch(`${baseUrl}/api/public/pilgrim-sos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: `Pilgrim SOS from User Website near ${nearest.name}`,
      ghat_id: mainGhatId,
      severity: "HIGH",
      kind: "MEDICAL",
      ambulance_needed: true,
    }),
  }).catch(() => undefined);

  return alert;
}

export function searchLostFoundCCTV(input: {
  person_name: string;
  age_approx: string;
  clothing_note: string;
}): LostFoundResult {
  const store = getStore();
  // Deterministic plausible match near Ghat 13 / Padmavathi Ghat or Kotilingala
  const candidateIds = [13, 2, 16, 1, 19];
  const pickId =
    candidateIds[
      (input.person_name.length + input.clothing_note.length) % candidateIds.length
    ];
  const ghat = store.ghats.find((g) => g.id === pickId) ?? store.ghats[12];
  return {
    id: `LF-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    person_name: input.person_name,
    age_approx: input.age_approx,
    clothing_note: input.clothing_note,
    status: "MATCH_FOUND",
    matched_camera_id: `ICCC-CAM-${String(pickId * 3 + 14).padStart(3, "0")}`,
    last_seen_ghat_id: ghat.id,
    last_seen_ghat_name: ghat.name,
    confidence_pct: 91,
    last_seen_at: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
  };
}

export function adminUpdateGhat(params: {
  ghat_id: number;
  is_closed?: boolean;
  occupancy_pct?: number;
  vip_capacity?: number;
}): Ghat | null {
  const store = getStore();
  const ghat = store.ghats.find((g) => g.id === params.ghat_id);
  if (!ghat) return null;

  if (typeof params.is_closed === "boolean") {
    ghat.is_closed = params.is_closed;
  }
  if (typeof params.occupancy_pct === "number") {
    const pct = Math.max(0, Math.min(100, Math.round(params.occupancy_pct)));
    ghat.occupancy_pct = pct;
    ghat.current_count = Math.round((pct / 100) * ghat.total_capacity);
    ghat.status = computeStatusFromPct(pct);
    ghat.wait_time_min =
      ghat.status === "GREEN"
        ? 5
        : ghat.status === "YELLOW"
        ? 14
        : ghat.status === "ORANGE"
        ? 26
        : 40;
  }
  if (typeof params.vip_capacity === "number" && params.vip_capacity >= 50) {
    store.slotCapacityOverrides.set(params.ghat_id, params.vip_capacity);
  }

  ghat.last_updated = new Date().toISOString();
  store.ghats = attachRebalanceSuggestions(store.ghats);
  store.lastSyncedAt = ghat.last_updated;
  notifyListeners();
  return store.ghats.find((g) => g.id === params.ghat_id) ?? ghat;
}
