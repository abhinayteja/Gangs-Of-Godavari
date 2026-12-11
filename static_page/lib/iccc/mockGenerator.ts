import {
  computeStatusFromPct,
  RIVER_STRETCH_METERS,
  TOTAL_GHATS,
} from "./constants";
import type { EBus, Ghat, ParkingLot, TrafficUpdate } from "./types";

const ICONIC_GHATS: Record<number, { name: string; sector: string }> = {
  1: { name: "Pushkar Ghat (Main)", sector: "Rajahmundry Central" },
  2: { name: "Markandeya Swamy Ghat", sector: "Rajahmundry Central" },
  3: { name: "Saraswati Ghat", sector: "Rajahmundry Central" },
  4: { name: "Gautami Ghat", sector: "Rajahmundry Central" },
  5: { name: "Kowtha Vari Ghat", sector: "Rajahmundry Central" },
  6: { name: "Subrahmanya Ghat", sector: "Innespeta" },
  7: { name: "Ramalingeswara Ghat", sector: "Innespeta" },
  8: { name: "Chitragupta Ghat", sector: "Innespeta" },
  9: { name: "Gayatri Ghat", sector: "Aryapuram" },
  10: { name: "Dakshina Kashi Ghat", sector: "Aryapuram" },
  11: { name: "Vasishta Ghat", sector: "Kotilingala" },
  12: { name: "Kotilingala Main Ghat", sector: "Kotilingala" },
  13: { name: "Padmavathi Ghat", sector: "Kotilingala" },
  14: { name: "T.T.D. Kalyana Ghat", sector: "Kotilingala" },
  15: { name: "Sri Rama Pada Ghat", sector: "Kotilingala" },
  16: { name: "Vijaya Vittala Ghat", sector: "Kambala Cheruvu" },
  17: { name: "Annapurna Ghat", sector: "Kambala Cheruvu" },
  18: { name: "Kovvuru Goshtapada Ghat", sector: "Kovvuru West" },
  19: { name: "Kovvuru VVIP Ghat", sector: "Kovvuru West" },
  20: { name: "Kovvuru Subba Rao Ghat", sector: "Kovvuru West" },
  21: { name: "Dowleswaram Barrage North", sector: "Dowleswaram" },
  22: { name: "Sir Arthur Cotton Ghat", sector: "Dowleswaram" },
  23: { name: "Dhavaleswaram Janardhana Ghat", sector: "Dowleswaram" },
  24: { name: "Kadiyapulanka River Ghat", sector: "South Stretch" },
};

const SECTORS = [
  "Rajahmundry Central",
  "Kotilingala",
  "Aryapuram",
  "Innespeta",
  "Kovvuru West",
  "Dowleswaram",
  "Lalacheruvu North",
  "Kambala Cheruvu",
];

// Deterministic pseudo-random helper for consistent initial layout
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

/**
 * Generates all 373 ghats across the 9,918m Rajahmundry-Kovvuru Godavari stretch.
 * Keeps Ghat 12 high-load RED and Ghat 13 (200m away) GREEN for ICCC load balancing.
 */
export function generateLiveGhats(now = new Date()): Ghat[] {
  const ghats: Ghat[] = [];
  const isoNow = now.toISOString();

  for (let id = 1; id <= TOTAL_GHATS; id++) {
    const r1 = seededRandom(id);
    const r2 = seededRandom(id * 17 + 3);
    const stretchMeter = Math.round(((id - 1) / (TOTAL_GHATS - 1)) * RIVER_STRETCH_METERS);
    const progress = (id - 1) / (TOTAL_GHATS - 1);

    // East bank curves slightly from South (Dowleswaram 16.968) to North (17.042)
    // West bank (Kovvuru) sits across the Godavari ~0.015 deg West
    const isWestBank = id >= 18 && id <= 85 && id % 3 === 0;
    const lat = Number((16.968 + progress * 0.072 + (r1 - 0.5) * 0.0014).toFixed(6));
    const lngBase = isWestBank ? 81.746 : 81.771;
    const lng = Number(
      (lngBase + Math.sin(progress * Math.PI * 2.2) * 0.008 + (r2 - 0.5) * 0.0012).toFixed(6)
    );

    const totalCapacity = id <= 25 ? 5000 : id <= 120 ? 3500 : 2500;

    // Realistic distribution: ~58% GREEN, ~22% YELLOW, ~13% ORANGE, ~7% RED
    let pct: number;
    if (id === 12) {
      pct = 96; // Featured ICCC overload ghat (Demo Flow)
    } else if (id === 13) {
      pct = 38; // Suggested 200m away GREEN ghat (Demo Flow)
    } else if (id === 1) {
      pct = 86; // Pushkar Main busy
    } else if (id === 2) {
      pct = 44;
    } else if (r1 < 0.58) {
      pct = Math.round(18 + r2 * 40); // GREEN 18-58%
    } else if (r1 < 0.80) {
      pct = Math.round(61 + r2 * 18); // YELLOW 61-79%
    } else if (r1 < 0.93) {
      pct = Math.round(81 + r2 * 13); // ORANGE 81-94%
    } else {
      pct = Math.round(96 + r2 * 4); // RED 96-100%
    }

    const currentCount = Math.min(totalCapacity, Math.round((pct / 100) * totalCapacity));
    const status = computeStatusFromPct(pct);
    const waitTimeMin =
      status === "GREEN"
        ? Math.max(2, Math.round(pct * 0.16))
        : status === "YELLOW"
        ? Math.round(10 + (pct - 60) * 0.45)
        : status === "ORANGE"
        ? Math.round(20 + (pct - 80) * 0.9)
        : Math.round(35 + (pct - 95) * 2.5);

    const iconic = ICONIC_GHATS[id];
    const sector = iconic?.sector ?? SECTORS[id % SECTORS.length];
    const name = iconic?.name ?? `${sector} Ghat #${id}`;

    ghats.push({
      id,
      name,
      sector,
      stretch_meter: stretchMeter,
      lat,
      lng,
      total_capacity: totalCapacity,
      current_count: currentCount,
      occupancy_pct: pct,
      status,
      water_level: Number((1.1 + r2 * 0.45).toFixed(2)),
      wait_time_min: waitTimeMin,
      toilet_distance_m: Math.round(25 + r1 * 80),
      toilet_queue_min: status === "RED" ? 8 : status === "ORANGE" ? 5 : 2,
      medical_distance_m: Math.round(60 + r2 * 140),
      wheelchair_accessible: id % 5 !== 0 || id === 13 || id === 1 || id === 19,
      shade_available: id % 4 !== 0 || id === 13 || id === 1,
      is_closed: false,
      last_updated: isoNow,
      suggested_ghat_id: null,
      suggested_ghat_name: null,
    });
  }

  return attachRebalanceSuggestions(ghats);
}

/**
 * Links every RED/ORANGE ghat to the closest GREEN ghat (Demo: Ghat 12 -> Ghat 13).
 */
export function attachRebalanceSuggestions(ghats: Ghat[]): Ghat[] {
  const greenGhats = ghats.filter((g) => g.status === "GREEN" && !g.is_closed);
  return ghats.map((g) => {
    if ((g.status === "RED" || g.status === "ORANGE") && greenGhats.length > 0) {
      if (g.id === 12) {
        const g13 = ghats.find((x) => x.id === 13);
        if (g13 && g13.status === "GREEN") {
          return { ...g, suggested_ghat_id: 13, suggested_ghat_name: g13.name };
        }
      }
      let best = greenGhats[0];
      let bestDist = Math.abs(best.stretch_meter - g.stretch_meter);
      for (const candidate of greenGhats) {
        const d = Math.abs(candidate.stretch_meter - g.stretch_meter);
        if (d < bestDist) {
          best = candidate;
          bestDist = d;
        }
      }
      return { ...g, suggested_ghat_id: best.id, suggested_ghat_name: best.name };
    }
    return { ...g, suggested_ghat_id: null, suggested_ghat_name: null };
  });
}

export function generateParking(now = new Date()): ParkingLot[] {
  const isoNow = now.toISOString();
  const baseLots: Array<Omit<ParkingLot, "occupancy_pct" | "status" | "last_updated">> = [
    {
      id: 1,
      name: "Kovvuru Bridge West Lot",
      zone: "Kovvuru Entry (NH-216A)",
      lat: 17.0112,
      lng: 81.7345,
      total_capacity: 4500,
      occupied: 3780, // 84% ORANGE (Demo Flow)
      shuttle_eta_min: 3,
      nearest_ghat_id: 18,
    },
    {
      id: 2,
      name: "Kotipalli Bus Stand & River Lot",
      zone: "Rajahmundry Central",
      lat: 17.0038,
      lng: 81.7798,
      total_capacity: 3200,
      occupied: 2944, // 92% ORANGE
      shuttle_eta_min: 4,
      nearest_ghat_id: 13,
    },
    {
      id: 3,
      name: "Kambala Cheruvu Multi-Tier Lot",
      zone: "Central Ring Road",
      lat: 17.0104,
      lng: 81.7875,
      total_capacity: 6000,
      occupied: 2640, // 44% GREEN
      shuttle_eta_min: 2,
      nearest_ghat_id: 16,
    },
    {
      id: 4,
      name: "Bommuru NH-16 Mega Park",
      zone: "South Bypass",
      lat: 16.9642,
      lng: 81.7982,
      total_capacity: 8500,
      occupied: 3570, // 42% GREEN
      shuttle_eta_min: 5,
      nearest_ghat_id: 21,
    },
    {
      id: 5,
      name: "Morampudi Junction Lot",
      zone: "East Corridor",
      lat: 16.9935,
      lng: 81.8054,
      total_capacity: 5000,
      occupied: 3450, // 69% YELLOW
      shuttle_eta_min: 4,
      nearest_ghat_id: 13,
    },
  ];

  return baseLots.map((lot) => {
    const pct = Math.round((lot.occupied / lot.total_capacity) * 100);
    return {
      ...lot,
      occupancy_pct: pct,
      status: computeStatusFromPct(pct),
      last_updated: isoNow,
    };
  });
}

export function generateTraffic(now = new Date()): TrafficUpdate[] {
  const isoNow = now.toISOString();
  return [
    {
      id: 1,
      road_name: "Godavari Road-cum-Rail Bridge",
      status: "CLOSED",
      message: "Godavari Bridge CLOSED 4:00 AM – 6:00 AM & during peak VIP convoy — Traffic Police API",
      divert_to: "Diwancheruvu – NH-16 4th Bridge Bypass",
      updated_at: isoNow,
    },
    {
      id: 2,
      road_name: "Kotilingala – Pushkar Ghat Riverfront Road",
      status: "SLOW",
      message: "Pedestrian-only buffer active; private cars diverted 600m inland",
      divert_to: "Kambala Cheruvu Lot + Free E-Bus Shuttle",
      updated_at: isoNow,
    },
    {
      id: 3,
      road_name: "Kovvuru – Gowthami Bridge Approach",
      status: "SLOW",
      message: "Parking lot at 84% capacity; follow E-Bus Loop 2 signage",
      divert_to: "Bommuru NH-16 Mega Park (42% occupied)",
      updated_at: isoNow,
    },
    {
      id: 4,
      road_name: "NH-16 Morampudi – Dowleswaram Corridor",
      status: "OPEN",
      message: "Clear movement; dedicated emergency & wheelchair shuttle lane active",
      divert_to: "Direct access to Bommuru & Morampudi Parking",
      updated_at: isoNow,
    },
  ];
}

export function generateEBuses(parkingLots: ParkingLot[]): EBus[] {
  const buses: EBus[] = [];
  const totalBuses = 200;
  for (let i = 1; i <= totalBuses; i++) {
    const lot = parkingLots[i % parkingLots.length];
    const r = seededRandom(i * 31);
    const targetGhatId = lot.nearest_ghat_id;
    buses.push({
      id: `EB-${String(i).padStart(3, "0")}`,
      route_code: `Loop-${(i % 5) + 1}`,
      from_parking: lot.name,
      to_ghat_id: targetGhatId,
      lat: Number((lot.lat + (r - 0.5) * 0.012).toFixed(5)),
      lng: Number((lot.lng + (seededRandom(i * 43) - 0.5) * 0.012).toFixed(5)),
      eta_min: Math.max(1, Math.round(lot.shuttle_eta_min + (r - 0.5) * 4)),
      occupancy_pct: Math.round(25 + r * 65),
    });
  }
  return buses;
}

/**
 * Simulates a 30-second ICCC Central Command pulse across all 373 ghats, parking, and e-buses.
 */
export function stepICCCSimulation(
  ghats: Ghat[],
  parking: ParkingLot[],
  buses: EBus[]
): { ghats: Ghat[]; parking: ParkingLot[]; buses: EBus[]; syncedAt: string } {
  const now = new Date();
  const syncedAt = now.toISOString();

  const updatedGhats = attachRebalanceSuggestions(
    ghats.map((g) => {
      if (g.is_closed) return { ...g, last_updated: syncedAt };
      // Keep Ghat 12 high & Ghat 13 comfortable during simulation unless manually overridden
      const deltaPct = Math.round((Math.random() - 0.48) * 3);
      let nextPct = Math.max(12, Math.min(99, g.occupancy_pct + deltaPct));
      if (g.id === 12) nextPct = Math.max(95, Math.min(99, nextPct));
      if (g.id === 13) nextPct = Math.max(30, Math.min(48, nextPct));
      const nextCount = Math.round((nextPct / 100) * g.total_capacity);
      const nextStatus = computeStatusFromPct(nextPct);
      const waitTimeMin =
        nextStatus === "GREEN"
          ? Math.max(2, Math.round(nextPct * 0.16))
          : nextStatus === "YELLOW"
          ? Math.round(10 + (nextPct - 60) * 0.45)
          : nextStatus === "ORANGE"
          ? Math.round(20 + (nextPct - 80) * 0.9)
          : Math.round(35 + (nextPct - 95) * 2.5);

      return {
        ...g,
        current_count: nextCount,
        occupancy_pct: nextPct,
        status: nextStatus,
        wait_time_min: waitTimeMin,
        last_updated: syncedAt,
      };
    })
  );

  const updatedParking = parking.map((lot) => {
    const delta = Math.round((Math.random() - 0.48) * 35);
    const occupied = Math.max(100, Math.min(lot.total_capacity, lot.occupied + delta));
    const pct = Math.round((occupied / lot.total_capacity) * 100);
    return {
      ...lot,
      occupied,
      occupancy_pct: pct,
      status: computeStatusFromPct(pct),
      last_updated: syncedAt,
    };
  });

  const updatedBuses = buses.map((b) => ({
    ...b,
    lat: Number((b.lat + (Math.random() - 0.5) * 0.0012).toFixed(5)),
    lng: Number((b.lng + (Math.random() - 0.5) * 0.0012).toFixed(5)),
    eta_min: Math.max(1, Math.min(9, b.eta_min + Math.round((Math.random() - 0.5) * 2))),
  }));

  return { ghats: updatedGhats, parking: updatedParking, buses: updatedBuses, syncedAt };
}
