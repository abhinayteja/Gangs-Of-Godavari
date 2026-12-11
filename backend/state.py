"""Thread-safe in-memory state container and deterministic reset for DRISHTI."""

from __future__ import annotations

import threading
import time
from datetime import datetime
from typing import Any, Dict, List, Optional

from backend.models import (
    EngineSnapshot,
    EngineStage,
    Ghat,
    Officer,
    Road,
    Role,
    StatusColor,
    Zone,
)


class AppState:
    def __init__(self) -> None:
        self.lock = threading.RLock()
        self.reset()

    def reset(self) -> None:
        with self.lock:
            now = datetime.utcnow()
            self.ghats: Dict[str, Ghat] = {
                "ghat1": Ghat(
                    ghat_id="ghat1",
                    name_en="Kotilingala Ghat (Ghat 1)",
                    name_te="కోటిలింగాల ఘాట్ (ఘాట్ 1)",
                    name_hi="कोटिलिंगाला घाट (घाट 1)",
                    capacity=3500,
                    current_count=1260,
                    load_pct=36.0,
                    flow_speed=1.1,
                    inflow_rate=18.0,
                    status=StatusColor.GREEN,
                    estimated_wait_mins=4,
                    holding_current=80,
                    holding_capacity=400,
                    verified=False,
                    lat=17.0115,
                    lng=81.7712,
                    updated_at=now,
                ),
                "ghat2": Ghat(
                    ghat_id="ghat2",
                    name_en="Saraswati Ghat (Ghat 2)",
                    name_te="సరస్వతి ఘాట్ (ఘాట్ 2)",
                    name_hi="सरस्वती घाट (घाट 2)",
                    capacity=3000,
                    current_count=1350,
                    load_pct=45.0,
                    flow_speed=0.95,
                    inflow_rate=22.0,
                    status=StatusColor.GREEN,
                    estimated_wait_mins=6,
                    holding_current=95,
                    holding_capacity=380,
                    verified=False,
                    lat=17.0074,
                    lng=81.7728,
                    updated_at=now,
                ),
                "ghat3": Ghat(
                    ghat_id="ghat3",
                    name_en="Pushkar Ghat (Ghat 3)",
                    name_te="పుష్కర ఘాట్ (ఘాట్ 3)",
                    name_hi="पुष्कर घाट (घाट 3)",
                    capacity=4000,
                    current_count=1880,
                    load_pct=47.0,
                    flow_speed=0.85,
                    inflow_rate=26.0,
                    status=StatusColor.GREEN,
                    estimated_wait_mins=8,
                    holding_current=140,
                    holding_capacity=500,
                    verified=False,
                    lat=17.0028,
                    lng=81.7745,
                    updated_at=now,
                ),
                "ghat4": Ghat(
                    ghat_id="ghat4",
                    name_en="Gouthami Ghat (Ghat 4)",
                    name_te="గౌతమి ఘాట్ (ఘాట్ 4)",
                    name_hi="गौतमी घाट (घाट 4)",
                    capacity=4500,
                    current_count=1620,
                    load_pct=36.0,
                    flow_speed=1.05,
                    inflow_rate=16.0,
                    status=StatusColor.GREEN,
                    estimated_wait_mins=5,
                    holding_current=90,
                    holding_capacity=550,
                    verified=False,
                    lat=16.9982,
                    lng=81.7764,
                    updated_at=now,
                ),
                "ghat5": Ghat(
                    ghat_id="ghat5",
                    name_en="Markandeya Ghat (Ghat 5)",
                    name_te="మార్కండేయ ఘాట్ (ఘాట్ 5)",
                    name_hi="मार्कंडेय घाट (घाट 5)",
                    capacity=5000,
                    current_count=1450,
                    load_pct=29.0,
                    flow_speed=1.15,
                    inflow_rate=12.0,
                    status=StatusColor.GREEN,
                    estimated_wait_mins=3,
                    holding_current=60,
                    holding_capacity=600,
                    verified=False,
                    lat=16.9935,
                    lng=81.7785,
                    updated_at=now,
                ),
            }

            self.zones: Dict[str, Zone] = {
                "entry_staircase": Zone(
                    zone_id="entry_staircase",
                    ghat_id="ghat3",
                    name="Pushkar Ghat Entry Staircase",
                    area_m2=400.0,
                    capacity=1600,
                    count=752,
                    density=1.88,
                    load_pct=47.0,
                    flow_speed=0.85,
                    inflow_rate=26.0,
                    inflow_history=[24.0, 25.0, 26.0],
                    occupancy_history=[44.0, 45.5, 47.0],
                    error_band=0.12,
                    confidence="HIGH",
                    source="SIMULATED",
                    status=StatusColor.GREEN,
                    updated_at=now,
                ),
                "ghat4_entry": Zone(
                    zone_id="ghat4_entry",
                    ghat_id="ghat4",
                    name="Gouthami Ghat Entry Ramp",
                    area_m2=450.0,
                    capacity=1800,
                    count=648,
                    density=1.44,
                    load_pct=36.0,
                    flow_speed=1.05,
                    inflow_rate=16.0,
                    inflow_history=[15.0, 15.5, 16.0],
                    occupancy_history=[34.0, 35.0, 36.0],
                    error_band=0.1,
                    confidence="HIGH",
                    source="SIMULATED",
                    status=StatusColor.GREEN,
                    updated_at=now,
                ),
            }

            self.officers: List[Officer] = [
                Officer(
                    officer_id="off_primary_a",
                    name="SI Ramesh Naidu (Officer A)",
                    role=Role.FIELD_OFFICER,
                    tier="primary",
                    ghat_id="ghat3",
                    status="FREE",
                    phone_ext="301",
                ),
                Officer(
                    officer_id="off_backup_b",
                    name="HC Lakshmi Devi (Officer B)",
                    role=Role.FIELD_OFFICER,
                    tier="backup",
                    ghat_id="ghat3",
                    status="FREE",
                    phone_ext="302",
                ),
                Officer(
                    officer_id="off_steward_c",
                    name="Steward Kiran Kumar",
                    role=Role.STEWARD,
                    tier="steward",
                    ghat_id="ghat3",
                    status="FREE",
                    phone_ext="303",
                ),
                Officer(
                    officer_id="off_inspector_z1",
                    name="CI Venkata Rao (Zone Inspector)",
                    role=Role.ZONE_INSPECTOR,
                    tier="zone_inspector",
                    ghat_id="ghat3",
                    status="FREE",
                    phone_ext="100",
                ),
            ]

            self.roads: Dict[str, Road] = {
                "road_pushkar_approach": Road(
                    road_id="road_pushkar_approach",
                    name="Pushkar Ghat Approach Rd",
                    ghat_id="ghat3",
                    status=StatusColor.GREEN,
                    one_way_clear=True,
                    verified=False,
                ),
                "road_gouthami_bypass": Road(
                    road_id="road_gouthami_bypass",
                    name="Gouthami Diversion Corridor",
                    ghat_id="ghat4",
                    status=StatusColor.GREEN,
                    one_way_clear=True,
                    verified=False,
                ),
                "road_markandeya_link": Road(
                    road_id="road_markandeya_link",
                    name="Markandeya Ring Road",
                    ghat_id="ghat5",
                    status=StatusColor.GREEN,
                    one_way_clear=True,
                    verified=False,
                ),
                "bridge_havelock": Road(
                    road_id="bridge_havelock",
                    name="Havelock Bridge (1897)",
                    ghat_id="ghat3",
                    status=StatusColor.GREEN,
                    one_way_clear=True,
                    verified=False,
                ),
                "bridge_arch": Road(
                    road_id="bridge_arch",
                    name="Godavari New Arch Bridge",
                    ghat_id="ghat4",
                    status=StatusColor.GREEN,
                    one_way_clear=True,
                    verified=False,
                ),
            }

            self.shuttles: Dict[str, Dict[str, Any]] = {
                "ghat1": {"active_buses": 8, "held": False, "hold_minutes": 0, "holding_bay_used": 2, "holding_bay_cap": 12},
                "ghat2": {"active_buses": 6, "held": False, "hold_minutes": 0, "holding_bay_used": 1, "holding_bay_cap": 10},
                "ghat3": {"active_buses": 12, "held": False, "hold_minutes": 0, "holding_bay_used": 3, "holding_bay_cap": 14},
                "ghat4": {"active_buses": 10, "held": False, "hold_minutes": 0, "holding_bay_used": 2, "holding_bay_cap": 14},
                "ghat5": {"active_buses": 9, "held": False, "hold_minutes": 0, "holding_bay_used": 1, "holding_bay_cap": 16},
            }

            self.signboards: Dict[str, Dict[str, Any]] = {
                "ghat3": {
                    "id": "ghat3",
                    "location": "Pushkar Ghat Gate 3A",
                    "direction": "NORTH",
                    "distance_m": 300,
                    "status": "NORMAL",
                    "text_en": "Ghat 3 Open - Proceed Safely to Snan",
                    "text_te": "ఘాట్ 3 తెరిచి ఉంది - సురక్షితంగా స్నానానికి వెళ్లండి",
                    "text_hi": "घाट 3 खुला है - सुरक्षित रूप से स्नान के लिए आगे बढ़ें",
                    "updated_at": now.isoformat(),
                    "demo_data": True,
                },
                "ghat4": {
                    "id": "ghat4",
                    "location": "Gouthami Ghat Approach",
                    "direction": "STRAIGHT",
                    "distance_m": 100,
                    "status": "NORMAL",
                    "text_en": "Gouthami Ghat (Ghat 4) Open - Low Wait",
                    "text_te": "గౌతమి ఘాట్ (ఘాట్ 4) తెరిచి ఉంది - తక్కువ నిరీక్షణ",
                    "text_hi": "गौतमी घाट (घाट 4) खुला है - कम प्रतीक्षा समय",
                    "updated_at": now.isoformat(),
                    "demo_data": True,
                },
                "ghat5": {
                    "id": "ghat5",
                    "location": "Markandeya Ghat Junction",
                    "direction": "EAST",
                    "distance_m": 450,
                    "status": "NORMAL",
                    "text_en": "Markandeya Ghat (Ghat 5) Open - Plenty of Space",
                    "text_te": "మార్కండేయ ఘాట్ (ఘాట్ 5) తెరిచి ఉంది - విశాలమైన స్థలం",
                    "text_hi": "मार्कंडेय घाट (घाट 5) खुला है - पर्याप्त स्थान उपलब्ध",
                    "updated_at": now.isoformat(),
                    "demo_data": True,
                },
            }

            self.incidents: List[Dict[str, Any]] = []
            self.teams: List[Dict[str, Any]] = [
                {"team_id": "ndrf_1", "name": "NDRF Boat Unit 1", "type": "RIVER_RESCUE", "ghat_id": "ghat3", "status": "STANDBY", "eta_mins": 3},
                {"team_id": "sdrf_2", "name": "SDRF Swimmer Squad", "type": "RIVER_RESCUE", "ghat_id": "ghat4", "status": "STANDBY", "eta_mins": 4},
                {"team_id": "ems_108", "name": "108 ALS Ambulance #4", "type": "MEDICAL", "ghat_id": "ghat3", "status": "STANDBY", "eta_mins": 5},
                {"team_id": "qrf_1", "name": "Quick Crowd Steward Unit", "type": "CROWD", "ghat_id": "ghat3", "status": "STANDBY", "eta_mins": 2},
            ]
            self.hospitals: List[Dict[str, Any]] = [
                {"hospital_id": "hosp_ggh", "name": "Govt General Hospital Rajahmundry", "distance_km": 2.4, "available_beds": 38, "receiving_status": "RECEIVING", "verified": False},
                {"hospital_id": "hosp_gsl", "name": "GSL Emergency Medical Hub", "distance_km": 4.8, "available_beds": 24, "receiving_status": "RECEIVING", "verified": False},
                {"hospital_id": "hosp_pushkar_camp", "name": "Pushkar Bund Field Hospital", "distance_km": 0.4, "available_beds": 12, "receiving_status": "RECEIVING", "verified": False},
            ]
            self.environment: Dict[str, Any] = {
                "river_level": 11.4,
                "river_danger_level": 14.5,
                "rain_mm": 0.0,
                "heat_index": 34.5,
                "barrage_discharge": 125000.0,
                "updated_at": now.isoformat(),
            }
            self.reunifications: List[Dict[str, Any]] = []
            self.facility_alerts: List[Dict[str, Any]] = []
            self.pa_drafts: List[Dict[str, Any]] = [
                {
                    "draft_id": "pa_init_1",
                    "ghat_id": "ghat3",
                    "text_en": "Ghat 3 is filling fast. Use Ghat 4 (300 m north) for faster snan.",
                    "text_te": "ఘాట్ 3 వేగంగా నిండుతోంది. త్వరిత స్నానం కోసం ఘాట్ 4 (300 మీ. ఉత్తరం) ఉపయోగించండి.",
                    "text_hi": "घाट 3 तेजी से भर रहा है। शीघ्र स्नान के लिए घाट 4 (300 मी. उत्तर) का उपयोग करें।",
                    "severity": "normal",
                    "status": "DRAFT",
                    "approvals": [],
                    "created_by": "system",
                    "created_at": now.isoformat(),
                }
            ]
            self.pa_broadcasts: List[Dict[str, Any]] = []
            self.public_alerts: List[Dict[str, Any]] = []

            # Simulation / failure flags
            self.active_scenario: str = "normal"
            self.network_down: bool = False
            self.power_ups_mode: bool = False
            self.camera_down: bool = False
            self.officer_down_sim: bool = False
            self.standby_mode: bool = False
            self.last_standby_sync: Optional[float] = None
            self.last_user_site_push: Dict[str, Any] = {
                "status": "IDLE",
                "pushed_at": None,
                "target": None,
                "pushed_by": None,
                "error": None,
            }

            # Closed-loop engine state
            self.engine: EngineSnapshot = EngineSnapshot(stage=EngineStage.IDLE)
            self.engine_deadlines: Dict[str, Optional[float]] = {
                "approval": None,
                "ack": None,
                "confirm": None,
                "density_recheck": None,
            }
            self.last_tick_ts: float = time.monotonic()
            self._scenario_task_id: int = 0


state = AppState()


def reset_state() -> None:
    state.reset()
