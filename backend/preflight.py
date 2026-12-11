"""5-point Pre-flight checklist before dispatching any crowd-control plan."""

from __future__ import annotations

from typing import List, Optional, Tuple

from backend import config
from backend.models import Officer, PreflightCheck, StatusColor
from backend.state import AppState


def run_preflight(
    app_state: AppState,
    target_ghat_id: str = "ghat3",
) -> Tuple[List[PreflightCheck], str, Optional[Officer], bool]:
    """Run all 5 preflight checks and return (checks, chosen_option, selected_officer, plan_blocked)."""
    with app_state.lock:
        target_ghat = app_state.ghats[target_ghat_id]
        ghat4 = app_state.ghats["ghat4"]
        ghat5 = app_state.ghats["ghat5"]
        inflow = target_ghat.inflow_rate

        # 1. alt_ghat_headroom
        proj_4 = round(ghat4.load_pct + ((inflow * 10.0) / ghat4.capacity * 100.0), 1)
        proj_5 = round(ghat5.load_pct + ((inflow * 10.0) / ghat5.capacity * 100.0), 1)

        if proj_4 <= config.PREFLIGHT_ALT_MAX_PCT and ghat4.load_pct <= config.PREFLIGHT_ALT_MAX_PCT:
            chosen_option = "DIVERT_GHAT4"
            alt_passed = True
            alt_reason = f"Ghat 4 projected {proj_4}% <= {config.PREFLIGHT_ALT_MAX_PCT}% headroom"
        elif proj_5 <= config.PREFLIGHT_ALT_MAX_PCT and ghat5.load_pct <= config.PREFLIGHT_ALT_MAX_PCT:
            chosen_option = "DIVERT_GHAT5"
            alt_passed = True
            alt_reason = (
                f"Ghat 4 projected {proj_4}% > {config.PREFLIGHT_ALT_MAX_PCT}%; "
                f"fallback to Ghat 5 (projected {proj_5}% <= {config.PREFLIGHT_ALT_MAX_PCT}%)"
            )
        else:
            chosen_option = "BUFFER_HOLD"
            alt_passed = False
            alt_reason = (
                f"Ghat 4 ({proj_4}%) and Ghat 5 ({proj_5}%) exceed {config.PREFLIGHT_ALT_MAX_PCT}%; "
                "activating upstream buffer hold"
            )

        check_alt = PreflightCheck(
            name="alt_ghat_headroom",
            passed=alt_passed,
            reason=alt_reason,
            value={
                "projected_ghat4_pct": proj_4,
                "projected_ghat5_pct": proj_5,
                "chosen_option": chosen_option,
            },
        )

        # 2. road_and_path
        divert_ghat_id = "ghat4" if chosen_option == "DIVERT_GHAT4" else ("ghat5" if chosen_option == "DIVERT_GHAT5" else target_ghat_id)
        relevant_roads = [r for r in app_state.roads.values() if r.ghat_id == divert_ghat_id]
        blocked_roads = [r for r in relevant_roads if r.status != StatusColor.GREEN or not r.one_way_clear]
        road_passed = len(blocked_roads) == 0
        if road_passed:
            road_reason = f"Diversion road(s) for {divert_ghat_id} GREEN and one-way clear"
        else:
            names = ", ".join(r.name for r in blocked_roads)
            road_reason = f"Blocked/congested road(s): {names}"
        check_road = PreflightCheck(
            name="road_and_path",
            passed=road_passed,
            reason=road_reason,
            value={"divert_ghat": divert_ghat_id, "blocked": [r.road_id for r in blocked_roads]},
        )

        # 3. officer selection chain: primary -> backup -> steward -> zone_inspector
        tier_order = ["primary", "backup", "steward", "zone_inspector"]
        selected_officer: Optional[Officer] = None
        skipped_reasons: List[str] = []
        for tier in tier_order:
            candidates = [o for o in app_state.officers if o.tier == tier]
            for off in candidates:
                if off.status == "FREE":
                    selected_officer = off
                    break
                skipped_reasons.append(f"{off.name} ({tier}) is {off.status}")
            if selected_officer is not None:
                break

        if selected_officer is not None:
            if skipped_reasons:
                officer_reason = f"{'; '.join(skipped_reasons)} -> {selected_officer.name} ({selected_officer.tier}) selected"
            else:
                officer_reason = f"Primary officer {selected_officer.name} is FREE"
            officer_passed = True
        else:
            officer_reason = "No officers available in chain (primary/backup/steward/zone_inspector all busy/down)"
            officer_passed = False

        check_officer = PreflightCheck(
            name="officer",
            passed=officer_passed,
            reason=officer_reason,
            value=selected_officer.officer_id if selected_officer else None,
        )

        # 4. shuttle_space
        shuttle = app_state.shuttles.get(target_ghat_id, {"holding_bay_used": 0, "holding_bay_cap": 10})
        holding_ok = (
            target_ghat.holding_current < target_ghat.holding_capacity
            and shuttle["holding_bay_used"] < shuttle["holding_bay_cap"]
        )
        shuttle_reason = (
            f"Holding area {target_ghat.holding_current}/{target_ghat.holding_capacity}, "
            f"bus bay {shuttle['holding_bay_used']}/{shuttle['holding_bay_cap']}"
        )
        check_shuttle = PreflightCheck(
            name="shuttle_space",
            passed=holding_ok,
            reason=shuttle_reason if holding_ok else f"Holding capacity saturated: {shuttle_reason}",
            value={
                "holding_current": target_ghat.holding_current,
                "holding_capacity": target_ghat.holding_capacity,
                "bus_bay_used": shuttle["holding_bay_used"],
                "bus_bay_cap": shuttle["holding_bay_cap"],
            },
        )

        # 5. exits_open
        closed_exits = [k for k, v in target_ghat.exits.items() if v != "OPEN"]
        exits_ok = len(closed_exits) == 0
        exits_reason = "All emergency exits OPEN" if exits_ok else f"CRITICAL: Exits not OPEN: {', '.join(closed_exits)}"
        check_exits = PreflightCheck(
            name="exits_open",
            passed=exits_ok,
            reason=exits_reason,
            value=target_ghat.exits,
        )

        checks = [check_alt, check_road, check_officer, check_shuttle, check_exits]
        plan_blocked = not exits_ok
        return checks, chosen_option, selected_officer, plan_blocked
