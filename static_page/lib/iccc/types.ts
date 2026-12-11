export type CrowdStatus = "GREEN" | "YELLOW" | "ORANGE" | "RED";

export type BookingType = "SINGLE" | "FAMILY_4" | "ELDERLY_WHEELCHAIR" | "NRI";

export type RouteNeed = "normal" | "elderly" | "wheelchair" | "family" | "women";

export type LanguageCode = "en" | "te" | "hi" | "ta";

export interface Ghat {
  id: number;
  name: string;
  sector: string;
  stretch_meter: number;
  lat: number;
  lng: number;
  total_capacity: number;
  current_count: number;
  occupancy_pct: number;
  status: CrowdStatus;
  water_level: number;
  wait_time_min: number;
  toilet_distance_m: number;
  toilet_queue_min: number;
  medical_distance_m: number;
  wheelchair_accessible: boolean;
  shade_available: boolean;
  is_closed: boolean;
  last_updated: string;
  suggested_ghat_id?: number | null;
  suggested_ghat_name?: string | null;
}

export interface TimeSlot {
  id: string;
  ghat_id: number;
  date: string;
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  label: string;
  vip_capacity: number;
  vip_booked: number;
  available: number;
  is_closed: boolean;
}

export interface BookingRecord {
  id: string;
  booking_ref: string;
  user_phone: string;
  ghat_id: number;
  ghat_name: string;
  slot_id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  booking_type: BookingType;
  persons: number;
  amount_inr: number;
  qr_code: string; // Signed JSON/HMAC token
  status: "CONFIRMED" | "CHECKED_IN" | "CANCELLED" | "EXPIRED";
  aadhaar_hash: string;
  created_at: string;
  expires_at: string;
}

export interface ParkingLot {
  id: number;
  name: string;
  zone: string;
  lat: number;
  lng: number;
  total_capacity: number;
  occupied: number;
  occupancy_pct: number;
  status: CrowdStatus;
  shuttle_eta_min: number;
  nearest_ghat_id: number;
  last_updated: string;
}

export interface TrafficUpdate {
  id: number;
  road_name: string;
  status: "OPEN" | "SLOW" | "CLOSED";
  message: string;
  divert_to: string;
  updated_at: string;
}

export interface EBus {
  id: string;
  route_code: string;
  from_parking: string;
  to_ghat_id: number;
  lat: number;
  lng: number;
  eta_min: number;
  occupancy_pct: number;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface PersonalizedRoute {
  id: "A" | "B" | "C";
  title: string;
  badge: string;
  recommended: boolean;
  duration_min: number;
  distance_m: number;
  crowd_status: CrowdStatus;
  wheelchair_friendly: boolean;
  avoids_red_ghats: boolean;
  polyline: RoutePoint[];
  steps: {
    instruction_en: string;
    instruction_te: string;
    instruction_hi: string;
    instruction_ta: string;
    distance_m: number;
  }[];
  shade_points: string[];
  water_points: string[];
}

export interface ControlPanelAdvisory {
  alert_id: string;
  title_en: string;
  title_te: string;
  title_hi: string;
  message_en: string;
  message_te: string;
  message_hi: string;
  severity: string;
  updated_at: string;
}

export interface SituationSummary {
  total_pilgrims_at_ghats: number;
  total_ghats: number;
  green_count: number;
  yellow_count: number;
  orange_count: number;
  red_count: number;
  avg_wait_min: number;
  water_safety_status: string;
  iccc_source: "ICCC_RTGS_LIVE" | "ICCC_SIMULATOR";
  last_synced_at: string;
  seconds_since_sync: number;
  demo_data?: boolean;
  advisories?: ControlPanelAdvisory[];
  featured_rebalance?: {
    crowded_ghat_id: number;
    crowded_ghat_name: string;
    crowded_pct: number;
    crowded_wait_min: number;
    suggested_ghat_id: number;
    suggested_ghat_name: string;
    suggested_pct: number;
    distance_m: number;
  } | null;
}

export interface SOSAlert {
  id: string;
  user_phone: string;
  lat: number;
  lng: number;
  nearest_ghat_id: number;
  nearest_ghat_name: string;
  assigned_unit: string;
  eta_min: number;
  status: "DISPATCHED" | "EN_ROUTE" | "RESOLVED";
  created_at: string;
}

export interface LostFoundResult {
  id: string;
  person_name: string;
  age_approx: string;
  clothing_note: string;
  status: "SCANNING_CCTV" | "MATCH_FOUND";
  matched_camera_id: string;
  last_seen_ghat_id: number;
  last_seen_ghat_name: string;
  confidence_pct: number;
  last_seen_at: string;
}
