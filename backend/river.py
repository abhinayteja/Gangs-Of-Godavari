"""River rescue, medical, hospital receiving, environment, reunification, and facility alerts."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict

from fastapi import HTTPException

from backend.audit import log_audit
from backend.models import (
    EnvironmentUpdateRequest,
    FacilityAlertRequest,
    HospitalUpdateRequest,
    IncidentCreateRequest,
    ReunificationRequest,
)
from backend.state import AppState

_INCIDENT_STAGES = ["REPORTED", "DISPATCHED", "ON_SCENE", "TRANSPORTING", "RESOLVED"]


def create_incident(app_state: AppState, req: IncidentCreateRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        inc_id = f"inc_{uuid.uuid4().hex[:6]}"
        assigned_team = "ems_108" if req.ambulance_needed else "ndrf_1"
        incident = {
            "incident_id": inc_id,
            "title": req.title,
            "ghat_id": req.ghat_id,
            "severity": req.severity,
            "kind": req.kind,
            "status": "REPORTED",
            "ambulance_needed": req.ambulance_needed,
            "assigned_team": assigned_team,
            "created_by": actor,
            "created_at": datetime.utcnow().isoformat(),
        }
        app_state.incidents.insert(0, incident)
        log_audit(actor, role, "INCIDENT_CREATE", inc_id, incident, "OK")
        return {"incident": incident, "demo_data": True}


def advance_incident(app_state: AppState, incident_id: str, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        inc = next((i for i in app_state.incidents if i["incident_id"] == incident_id), None)
        if not inc:
            raise HTTPException(status_code=404, detail=f"Unknown incident '{incident_id}'")
        cur_idx = _INCIDENT_STAGES.index(inc["status"]) if inc["status"] in _INCIDENT_STAGES else 0
        next_status = _INCIDENT_STAGES[min(cur_idx + 1, len(_INCIDENT_STAGES) - 1)]
        inc["status"] = next_status
        inc["updated_at"] = datetime.utcnow().isoformat()
        for team in app_state.teams:
            if team["team_id"] == inc.get("assigned_team"):
                team["status"] = "STANDBY" if next_status == "RESOLVED" else "ACTIVE"
        log_audit(actor, role, "INCIDENT_ADVANCE", incident_id, {"status": next_status}, "OK")
        return {"incident": inc, "demo_data": True}


def update_hospital_status(app_state: AppState, req: HospitalUpdateRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        hosp = next((h for h in app_state.hospitals if h["hospital_id"] == req.hospital_id), None)
        if not hosp:
            raise HTTPException(status_code=404, detail=f"Unknown hospital '{req.hospital_id}'")
        hosp["receiving_status"] = req.receiving_status
        if req.available_beds is not None:
            hosp["available_beds"] = req.available_beds
        log_audit(actor, role, "HOSPITAL_STATUS_UPDATE", req.hospital_id, req.model_dump(), "OK")
        return {"hospital": hosp, "demo_data": True}


def update_environment(app_state: AppState, req: EnvironmentUpdateRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        app_state.environment.update(
            {
                "river_level": req.river_level,
                "rain_mm": req.rain_mm,
                "heat_index": req.heat_index,
                "barrage_discharge": req.barrage_discharge,
                "updated_at": datetime.utcnow().isoformat(),
            }
        )
        log_audit(actor, role, "ENVIRONMENT_UPDATE", "godavari_env", req.model_dump(), "OK")
        return {"environment": app_state.environment, "demo_data": True}


def create_reunification(app_state: AppState, req: ReunificationRequest, actor: str, role: str) -> Dict[str, Any]:
    """Privacy-preserving missing/found entry: stores only contact_number + home_village + ghat/age_group."""
    with app_state.lock:
        entry = {
            "case_id": f"reu_{uuid.uuid4().hex[:6]}",
            "type": req.type,
            "contact_number": req.contact_number,
            "home_village": req.home_village,
            "ghat_id": req.ghat_id,
            "age_group": req.age_group,
            "created_at": datetime.utcnow().isoformat(),
        }
        app_state.reunifications.insert(0, entry)
        log_audit(actor, role, "REUNIFICATION_LOG", entry["case_id"], {"ghat_id": req.ghat_id, "type": req.type}, "OK")
        return {"case": entry, "demo_data": True}


def create_facility_alert(app_state: AppState, req: FacilityAlertRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        alert = {
            "alert_id": f"fac_{uuid.uuid4().hex[:6]}",
            "type": req.type,
            "ghat_id": req.ghat_id,
            "note": req.note or "",
            "reported_by": actor,
            "status": "OPEN",
            "created_at": datetime.utcnow().isoformat(),
        }
        app_state.facility_alerts.insert(0, alert)
        if req.type == "HELP_NEEDED":
            app_state.incidents.insert(
                0,
                {
                    "incident_id": f"inc_{uuid.uuid4().hex[:6]}",
                    "title": f"Officer Help Request at {req.ghat_id}: {req.note or 'Immediate backup'}",
                    "ghat_id": req.ghat_id,
                    "severity": "HIGH",
                    "kind": "CROWD",
                    "status": "DISPATCHED",
                    "ambulance_needed": False,
                    "assigned_team": "qrf_1",
                    "created_by": actor,
                    "created_at": datetime.utcnow().isoformat(),
                },
            )
        log_audit(actor, role, "FACILITY_ALERT", req.ghat_id, alert, "OK")
        return {"alert": alert, "demo_data": True}
