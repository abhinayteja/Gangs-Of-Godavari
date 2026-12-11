import type { BookingType, CrowdStatus } from "./types";

/**
 * Godavari Natural Palette (No AI neon gradients)
 * Directly matches Section 3 of the Build Doc.
 */
export const NATURAL_PALETTE = {
  riverWater: "#2F6B6B",
  riverWaterHover: "#264F4F",
  dawnMist: "#F5F1E8",
  sandstoneGhat: "#C4A484",
  templeStone: "#E8DDD0",
  forestGreen: "#3A6B4A",
  forestDark: "#3A4A3A",
  terracotta: "#B87A4A",
  earthRed: "#8B3A3A",
  inkText: "#23241F",
  accentGold: "#D4A76A",
} as const;

export const STATUS_COLORS: Record<
  CrowdStatus,
  { hex: string; bg: string; border: string; text: string; label: string }
> = {
  GREEN: {
    hex: "#3A6B4A",
    bg: "#E6EFE8",
    border: "#3A6B4A",
    text: "#2A4D36",
    label: "Safe & Open",
  },
  YELLOW: {
    hex: "#C4A484",
    bg: "#F3ECE1",
    border: "#C4A484",
    text: "#5C4730",
    label: "Moderate",
  },
  ORANGE: {
    hex: "#B87A4A",
    bg: "#F4E7DC",
    border: "#B87A4A",
    text: "#6E4221",
    label: "Heavy Crowd",
  },
  RED: {
    hex: "#8B3A3A",
    bg: "#F2E3E3",
    border: "#8B3A3A",
    text: "#642424",
    label: "At Capacity",
  },
};

export function computeStatusFromPct(pct: number): CrowdStatus {
  if (pct < 60) return "GREEN";
  if (pct < 80) return "YELLOW";
  if (pct <= 95) return "ORANGE";
  return "RED";
}

export const BOOKING_TYPE_CONFIG: Record<
  BookingType,
  {
    title: string;
    subtitle: string;
    priceInr: number;
    persons: number;
    perk: string;
  }
> = {
  SINGLE: {
    title: "Single VIP Pass",
    subtitle: "Priority bathing lane, 15 min slotted access",
    priceInr: 500,
    persons: 1,
    perk: "Priority lane + 15 min bathing",
  },
  FAMILY_4: {
    title: "Family Pass (4 Members)",
    subtitle: "Shaded resting tent & priority lane for 4 pilgrims",
    priceInr: 2000,
    persons: 4,
    perk: "Shaded tent + 4 priority entries",
  },
  ELDERLY_WHEELCHAIR: {
    title: "Elderly / Wheelchair (FREE)",
    subtitle: "Reserved ramp-only access + volunteer assistant",
    priceInr: 0,
    persons: 2,
    perk: "FREE reserved + assistant + wheelchair route",
  },
  NRI: {
    title: "NRI Dedicated Desk",
    subtitle: "Passport/OCI fast-track desk & multilingual escort",
    priceInr: 1500,
    persons: 1,
    perk: "Dedicated NRI desk + multilingual escort",
  },
};

export interface DailySlotTemplate {
  index: number;
  start_time: string;
  end_time: string;
  label: string;
}

/**
 * Generates the exact 33 daily 30-minute slots from 3:30 AM to 8:00 PM
 * (03:30-04:00 ... 19:30-20:00 => 16.5 hours * 2 = 33 slots).
 */
export function getDailySlotTemplates(): DailySlotTemplate[] {
  const templates: DailySlotTemplate[] = [];
  let minutes = 3 * 60 + 30; // 03:30
  for (let i = 0; i < 33; i++) {
    const startH = Math.floor(minutes / 60);
    const startM = minutes % 60;
    const endMinutes = minutes + 30;
    const endH = Math.floor(endMinutes / 60);
    const endM = endMinutes % 60;

    const pad = (n: number) => String(n).padStart(2, "0");
    const fmt12 = (h: number, m: number) => {
      const suffix = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${pad(m)} ${suffix}`;
    };

    templates.push({
      index: i + 1,
      start_time: `${pad(startH)}:${pad(startM)}`,
      end_time: `${pad(endH)}:${pad(endM)}`,
      label: `${fmt12(startH, startM)} – ${fmt12(endH, endM)}`,
    });
    minutes = endMinutes;
  }
  return templates;
}

export const TOTAL_GHATS = 373;
export const RIVER_STRETCH_METERS = 9918;
