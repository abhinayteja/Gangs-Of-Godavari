"""PA Console: multilingual drafts, alarming-word / length guardrails, two-approver critical rule."""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Any, Dict, List

from fastapi import HTTPException

from backend.audit import log_audit
from backend.guards import guard_two_approvers
from backend.models import PAApproveRequest, PABroadcastRequest, PADraftRequest
from backend.state import AppState

_ALARMING_WORDS = re.compile(r"\b(stampede|danger|panic|crush)\b", re.IGNORECASE)


def _check_pa_warnings(text_en: str) -> List[str]:
    warnings: List[str] = []
    matches = _ALARMING_WORDS.findall(text_en)
    if matches:
        warnings.append(
            f"Avoid alarming words ({', '.join(sorted(set(m.lower() for m in matches)))}); use calm directional phrasing."
        )
    word_count = len(text_en.split())
    if word_count > 25:
        warnings.append(f"Message has {word_count} words (recommended <= 25 words for clarity).")
    return warnings


def create_draft(app_state: AppState, req: PADraftRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        draft_id = f"pa_{uuid.uuid4().hex[:6]}"
        warnings = _check_pa_warnings(req.text_en)
        draft = {
            "draft_id": draft_id,
            "ghat_id": req.ghat_id,
            "text_en": req.text_en,
            "text_te": req.text_te,
            "text_hi": req.text_hi,
            "severity": req.severity,
            "status": "DRAFT",
            "approvals": [],
            "warnings": warnings,
            "created_by": actor,
            "created_at": datetime.utcnow().isoformat(),
        }
        app_state.pa_drafts.insert(0, draft)
        log_audit(actor, role, "PA_DRAFT_CREATE", draft_id, {"severity": req.severity, "warnings": warnings}, "OK")
        return {"draft": draft, "warnings": warnings, "demo_data": True}


def approve_draft(app_state: AppState, req: PAApproveRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        draft = next((d for d in app_state.pa_drafts if d["draft_id"] == req.draft_id), None)
        if not draft:
            raise HTTPException(status_code=404, detail=f"Unknown draft_id '{req.draft_id}'")

        draft["approvals"] = guard_two_approvers(draft["approvals"], actor, req.draft_id, role=role)
        required = 2 if draft["severity"] == "critical" else 1
        if len(draft["approvals"]) >= required:
            draft["status"] = "APPROVED"
        else:
            draft["status"] = "PENDING_SECOND_APPROVAL"

        log_audit(
            actor,
            role,
            "PA_DRAFT_APPROVE",
            req.draft_id,
            {"approvals": draft["approvals"], "required": required, "status": draft["status"]},
            "OK",
        )
        return {"draft": draft, "required_approvals": required, "demo_data": True}


def broadcast_draft(app_state: AppState, req: PABroadcastRequest, actor: str, role: str) -> Dict[str, Any]:
    with app_state.lock:
        draft = next((d for d in app_state.pa_drafts if d["draft_id"] == req.draft_id), None)
        if not draft:
            raise HTTPException(status_code=404, detail=f"Unknown draft_id '{req.draft_id}'")

        required = 2 if draft["severity"] == "critical" else 1
        distinct_approvers = set(draft["approvals"])
        if len(distinct_approvers) < required:
            log_audit(
                actor,
                role,
                "PA_BROADCAST_BLOCKED",
                req.draft_id,
                f"Needs {required} distinct approvers, has {len(distinct_approvers)}",
                "REJECTED_403",
            )
            raise HTTPException(
                status_code=403,
                detail=f"Critical PA message requires {required} distinct approvers (currently {len(distinct_approvers)}).",
            )

        draft["status"] = "BROADCAST"
        record = {
            "broadcast_id": f"bc_{uuid.uuid4().hex[:6]}",
            "draft_id": req.draft_id,
            "ghat_id": draft["ghat_id"],
            "text_en": draft["text_en"],
            "text_te": draft["text_te"],
            "text_hi": draft["text_hi"],
            "severity": draft["severity"],
            "channels": req.channels,
            "broadcast_by": actor,
            "timestamp": datetime.utcnow().isoformat(),
        }
        app_state.pa_broadcasts.insert(0, record)

        if "signboard" in req.channels and draft["ghat_id"] in app_state.signboards:
            sb = app_state.signboards[draft["ghat_id"]]
            sb["text_en"] = draft["text_en"]
            sb["text_te"] = draft["text_te"]
            sb["text_hi"] = draft["text_hi"]
            sb["status"] = "DIVERT" if draft["severity"] != "normal" else sb["status"]
            sb["updated_at"] = datetime.utcnow().isoformat()

        if "public" in req.channels:
            app_state.public_alerts.insert(
                0,
                {
                    "alert_id": f"pub_{uuid.uuid4().hex[:6]}",
                    "ghat_id": draft["ghat_id"],
                    "title_en": f"PA Advisory - {draft['ghat_id'].upper()}",
                    "title_te": f"ప్రకటన - {draft['ghat_id'].upper()}",
                    "title_hi": f"सार्वजनिक सूचना - {draft['ghat_id'].upper()}",
                    "message_en": draft["text_en"],
                    "message_te": draft["text_te"],
                    "message_hi": draft["text_hi"],
                    "severity": draft["severity"],
                    "approved": True,
                    "replaced_by": None,
                    "updated_at": datetime.utcnow().isoformat(),
                },
            )

        log_audit(actor, role, "PA_BROADCAST", req.draft_id, {"channels": req.channels}, "OK")
        return {"broadcast": record, "warnings": _check_pa_warnings(draft["text_en"]), "demo_data": True}
