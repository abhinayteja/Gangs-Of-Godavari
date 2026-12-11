"""Cross-department incident, traffic, and crowd orchestrator."""

from __future__ import annotations

from typing import Any, Dict, List

from backend.models import StatusColor
from backend.state import AppState


def correlate(app_state: AppState, ghat_id: str = "ghat3") -> Dict[str, Any]:
    """Correlate ghat density, approach roads, active river/medical incidents, and environment."""
    with app_state.lock:
        ghat = app_state.ghats[ghat_id]
        approach_roads = [r for r in app_state.roads.values() if r.ghat_id == ghat_id]
        red_roads = [r for r in approach_roads if r.status == StatusColor.RED]
        active_incidents = [i for i in app_state.incidents if i.get("status") != "RESOLVED"]
        ambulance_requests = [i for i in active_incidents if i.get("ambulance_needed")]

        recommendations: List[str] = []
        severity = "NORMAL"

        if ghat.load_pct >= 85.0:
            severity = "HIGH"
            recommendations.append(f"Meter {ghat.name_en} entry staircase; divert inflow north.")

        if red_roads:
            severity = "CRITICAL" if severity == "HIGH" else "HIGH"
            recommendations.append(
                f"Approach road congested ({', '.join(r.name for r in red_roads)}): hold incoming shuttles upstream."
            )

        if active_incidents:
            severity = "CRITICAL"
            recommendations.append(
                f"{len(active_incidents)} active river/medical incident(s): prioritize rescue & medical staging."
            )

        if ambulance_requests:
            severity = "CRITICAL"
            recommendations.append("Activate Green Ambulance Corridor on Markandeya Ring / East Lane.")

        if app_state.environment.get("heat_index", 0) >= 40.0:
            recommendations.append("High heat index: trigger ORS/water PA advisory.")

        return {
            "ghat_id": ghat_id,
            "severity": severity,
            "red_roads": [r.road_id for r in red_roads],
            "active_incidents": len(active_incidents),
            "ambulance_corridor_recommended": len(ambulance_requests) > 0,
            "recommendations": recommendations,
            "demo_data": True,
        }
