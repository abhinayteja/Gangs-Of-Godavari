"""Pydantic v2 models for DRISHTI Crowd Safety Command Platform."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class StatusColor(str, Enum):
    GREEN = "GREEN"
    ORANGE = "ORANGE"
    RED = "RED"


class EngineStage(str, Enum):
    IDLE = "IDLE"
    DETECTED = "DETECTED"
    DECIDED = "DECIDED"
    AWAITING_APPROVAL = "AWAITING_APPROVAL"
    DISPATCHED = "DISPATCHED"
    AWAITING_ACK = "AWAITING_ACK"
    AWAITING_CONFIRM = "AWAITING_CONFIRM"
    VERIFYING = "VERIFYING"
    CLOSED = "CLOSED"
    ESCALATED = "ESCALATED"


class Role(str, Enum):
    CENTRAL_COMMAND = "central_command"
    GHAT_CONTROLLER = "ghat_controller"
    ZONE_INSPECTOR = "zone_inspector"
    JOINT_CONTROL_ROOM = "joint_control_room"
    FIELD_OFFICER = "field_officer"
    STEWARD = "steward"
    TRAFFIC_CONTROLLER = "traffic_controller"
    MEDICAL_CONTROLLER = "medical_controller"
    ANNOUNCER = "announcer"
    PUBLIC_VIEWER = "public_viewer"


class Zone(BaseModel):
    zone_id: str
    ghat_id: str
    name: str
    area_m2: float = 400.0
    capacity: int = 1600
    count: int = 0
    density: float = 0.0
    load_pct: float = 0.0
    flow_speed: float = 1.0
    inflow_rate: float = 10.0
    inflow_history: List[float] = Field(default_factory=list)
    occupancy_history: List[float] = Field(default_factory=list)
    error_band: float = 0.1
    confidence: str = "HIGH"
    source: str = "SIMULATED"
    status: StatusColor = StatusColor.GREEN
    hysteresis_since: Optional[float] = None
    camera_down: bool = False
    manual_required: bool = False
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class Ghat(BaseModel):
    ghat_id: str
    name_en: str
    name_te: str
    name_hi: str
    capacity: int
    current_count: int
    load_pct: float
    flow_speed: float = 1.0
    inflow_rate: float = 12.0
    status: StatusColor = StatusColor.GREEN
    estimated_wait_mins: int = 5
    diversion_note_en: str = ""
    diversion_note_te: str = ""
    diversion_note_hi: str = ""
    exits: Dict[str, str] = Field(default_factory=lambda: {"exit_1": "OPEN", "exit_2": "OPEN"})
    holding_current: int = 120
    holding_capacity: int = 500
    verified: bool = False
    lat: float
    lng: float
    updated_at: datetime = Field(default_factory=datetime.utcnow)


class Officer(BaseModel):
    officer_id: str
    name: str
    role: Role
    tier: Literal["primary", "backup", "steward", "zone_inspector"]
    ghat_id: str
    status: Literal["FREE", "BUSY", "DOWN"] = "FREE"
    phone_ext: str = "101"


class Road(BaseModel):
    road_id: str
    name: str
    ghat_id: str
    status: StatusColor = StatusColor.GREEN
    one_way_clear: bool = True
    corridor_active: bool = False
    verified: bool = False


class Order(BaseModel):
    order_id: str
    kind: Literal["officer", "pa_signboard", "bus_control"]
    target: str
    instruction: str
    instruction_te: str = ""
    instruction_hi: str = ""
    requires_approval: bool = False
    approved: bool = False
    approved_by: Optional[str] = None
    sent: bool = False
    delivered: bool = False
    acked: bool = False
    acked_by: Optional[str] = None
    confirmed: bool = False
    confirmed_by: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)


class PreflightCheck(BaseModel):
    name: str
    passed: bool
    reason: str
    value: Any = None


class HistoryEntry(BaseModel):
    stage: EngineStage
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    actor: str = "system"
    note: str = ""


class EngineSnapshot(BaseModel):
    stage: EngineStage = EngineStage.IDLE
    target_ghat_id: str = "ghat3"
    target_zone_id: str = "entry_staircase"
    trigger_reasons: List[str] = Field(default_factory=list)
    recommended_by: Optional[str] = None
    chosen_option: Optional[str] = None
    selected_officer: Optional[Officer] = None
    checklist: List[PreflightCheck] = Field(default_factory=list)
    orders: List[Order] = Field(default_factory=list)
    escalation_level: int = 0
    escalation_target: Optional[str] = None
    red_alert: bool = False
    timers: Dict[str, Optional[float]] = Field(default_factory=dict)
    history: List[HistoryEntry] = Field(default_factory=list)
    density_at_confirm: Optional[float] = None
    demo_data: bool = True


class GhatUpdateRequest(BaseModel):
    zone_id: str
    count: int = Field(ge=0)
    density: float = Field(ge=0.0)
    error_band: float = Field(ge=0.0, default=0.1)
    confidence: str = "HIGH"
    source: str = "CAMERA"
    flow_speed: Optional[float] = Field(default=None, ge=0.0)
    inflow_rate: Optional[float] = Field(default=None, ge=0.0)


class LoginRequest(BaseModel):
    username: str
    password: str


class EngineActionRequest(BaseModel):
    note: Optional[str] = ""
    custom_instruction: Optional[str] = None
    target_exit: Optional[str] = None


class TrafficUpdateRequest(BaseModel):
    road_id: str
    status: StatusColor
    one_way_clear: bool = True
    corridor_active: Optional[bool] = None


class ShuttleHoldRequest(BaseModel):
    ghat_id: str
    minutes: int = Field(ge=1, le=120)


class IncidentCreateRequest(BaseModel):
    title: str
    ghat_id: str
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "MEDIUM"
    kind: Literal["RIVER", "MEDICAL", "CROWD", "INFRA"] = "RIVER"
    ambulance_needed: bool = False


class EnvironmentUpdateRequest(BaseModel):
    river_level: float = Field(ge=0.0)
    rain_mm: float = Field(ge=0.0)
    heat_index: float = Field(ge=0.0)
    barrage_discharge: float = Field(ge=0.0)


class ReunificationRequest(BaseModel):
    type: Literal["MISSING", "FOUND"]
    contact_number: str = Field(min_length=6, max_length=20)
    home_village: str = Field(min_length=2, max_length=100)
    ghat_id: str
    age_group: Literal["CHILD", "ADULT", "ELDERLY"]


class FacilityAlertRequest(BaseModel):
    type: Literal["TOILET_FULL", "WATER_EMPTY", "HEATSTROKE", "POWER_ISSUE", "HELP_NEEDED"]
    ghat_id: str
    note: Optional[str] = ""


class PADraftRequest(BaseModel):
    ghat_id: str = "ghat3"
    text_en: str
    text_te: str
    text_hi: str
    severity: Literal["normal", "advisory", "critical"] = "normal"


class PAApproveRequest(BaseModel):
    draft_id: str


class PABroadcastRequest(BaseModel):
    draft_id: str
    channels: List[str] = Field(default_factory=lambda: ["pa", "signboard", "public"])


class PublicClarifyRequest(BaseModel):
    replaces_alert_id: Optional[str] = None
    title_en: str
    title_te: str
    title_hi: str
    message_en: str
    message_te: str
    message_hi: str
    severity: Literal["normal", "advisory", "critical"] = "advisory"


class HospitalUpdateRequest(BaseModel):
    hospital_id: str
    receiving_status: Literal["RECEIVING", "LIMITED", "DIVERT"]
    available_beds: Optional[int] = Field(default=None, ge=0)
