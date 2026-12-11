export type Lang = "en" | "te" | "hi";

export type StatusColor = "GREEN" | "ORANGE" | "RED";

export type EngineStage =
  | "IDLE"
  | "DETECTED"
  | "DECIDED"
  | "AWAITING_APPROVAL"
  | "DISPATCHED"
  | "AWAITING_ACK"
  | "AWAITING_CONFIRM"
  | "VERIFYING"
  | "CLOSED"
  | "ESCALATED";

export interface Ghat {
  ghat_id: string;
  name_en: string;
  name_te: string;
  name_hi: string;
  capacity: number;
  current_count: number;
  load_pct: number;
  flow_speed: number;
  inflow_rate: number;
  status: StatusColor;
  estimated_wait_mins: number;
  diversion_note_en: string;
  diversion_note_te: string;
  diversion_note_hi: string;
  exits: Record<string, string>;
  holding_current: number;
  holding_capacity: number;
  verified: boolean;
  lat: number;
  lng: number;
  updated_at: string;
}

export interface Zone {
  zone_id: string;
  ghat_id: string;
  name: string;
  area_m2: number;
  capacity: number;
  count: number;
  density: number;
  load_pct: number;
  flow_speed: number;
  inflow_rate: number;
  inflow_history: number[];
  occupancy_history: number[];
  error_band: number;
  confidence: string;
  source: string;
  status: StatusColor;
  camera_down: boolean;
  manual_required: boolean;
  updated_at: string;
}

export interface Officer {
  officer_id: string;
  name: string;
  role: string;
  tier: string;
  ghat_id: string;
  status: "FREE" | "BUSY" | "DOWN";
  phone_ext: string;
}

export interface Road {
  road_id: string;
  name: string;
  ghat_id: string;
  status: StatusColor;
  one_way_clear: boolean;
  corridor_active: boolean;
  verified: boolean;
}

export interface PreflightCheck {
  name: string;
  passed: boolean;
  reason: string;
  value: unknown;
}

export interface Order {
  order_id: string;
  kind: "officer" | "pa_signboard" | "bus_control";
  target: string;
  instruction: string;
  instruction_te: string;
  instruction_hi: string;
  requires_approval: boolean;
  approved: boolean;
  approved_by?: string | null;
  sent: boolean;
  delivered: boolean;
  acked: boolean;
  acked_by?: string | null;
  confirmed: boolean;
  confirmed_by?: string | null;
  created_at: string;
}

export interface HistoryEntry {
  stage: EngineStage;
  timestamp: string;
  actor: string;
  note: string;
}

export interface EngineState {
  stage: EngineStage;
  target_ghat_id: string;
  target_zone_id: string;
  trigger_reasons: string[];
  recommended_by?: string | null;
  chosen_option?: string | null;
  selected_officer?: Officer | null;
  checklist: PreflightCheck[];
  orders: Order[];
  escalation_level: number;
  escalation_target?: string | null;
  red_alert: boolean;
  timers: Record<string, number | null>;
  history: HistoryEntry[];
  density_at_confirm?: number | null;
  demo_data: boolean;
}

export interface Incident {
  incident_id: string;
  title: string;
  ghat_id: string;
  severity: string;
  kind: string;
  status: string;
  ambulance_needed: boolean;
  assigned_team: string;
  created_at: string;
}

export interface Team {
  team_id: string;
  name: string;
  type: string;
  ghat_id: string;
  status: string;
  eta_mins: number;
}

export interface Hospital {
  hospital_id: string;
  name: string;
  distance_km: number;
  available_beds: number;
  receiving_status: "RECEIVING" | "LIMITED" | "DIVERT";
  verified: boolean;
}

export interface PADraft {
  draft_id: string;
  ghat_id: string;
  text_en: string;
  text_te: string;
  text_hi: string;
  severity: "normal" | "advisory" | "critical";
  status: string;
  approvals: string[];
  warnings?: string[];
  created_by: string;
  created_at: string;
}

export interface PABroadcast {
  broadcast_id: string;
  ghat_id: string;
  text_en: string;
  text_te: string;
  text_hi: string;
  severity: string;
  channels: string[];
  broadcast_by: string;
  timestamp: string;
}

export interface AuditLog {
  id: number;
  user: string;
  role: string;
  action: string;
  target: string;
  details: string;
  result: string;
  timestamp: string;
}

export interface FullState {
  ghats: Record<string, Ghat>;
  zones: Record<string, Zone>;
  officers: Officer[];
  roads: Record<string, Road>;
  shuttles: Record<string, { active_buses: number; held: boolean; hold_minutes: number; holding_bay_used: number; holding_bay_cap: number }>;
  signboards: Record<string, {
    id: string;
    location: string;
    direction: string;
    distance_m: number;
    status: string;
    text_en: string;
    text_te: string;
    text_hi: string;
    updated_at: string;
    demo_data: boolean;
  }>;
  incidents: Incident[];
  teams: Team[];
  hospitals: Hospital[];
  environment: {
    river_level: number;
    river_danger_level: number;
    rain_mm: number;
    heat_index: number;
    barrage_discharge: number;
    updated_at: string;
  };
  facility_alerts: Array<{ alert_id: string; type: string; ghat_id: string; note: string; reported_by: string; status: string; created_at: string }>;
  reunifications: Array<{ case_id: string; type: string; contact_number: string; home_village: string; ghat_id: string; age_group: string; created_at: string }>;
  pa_drafts: PADraft[];
  pa_broadcasts: PABroadcast[];
  active_scenario: string;
  flags: {
    network_down: boolean;
    power_ups_mode: boolean;
    camera_down: boolean;
    officer_down_sim: boolean;
    standby_mode: boolean;
  };
  engine: EngineState;
  last_user_site_push?: {
    status: string;
    pushed_at: string | null;
    target: string | null;
    pushed_by: string | null;
    error: string | null;
  };
  demo_data: boolean;
}
