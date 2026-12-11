"""Safety and governance guards enforced before saving orders or publishing critical PA."""

from __future__ import annotations

import re
from typing import List

from fastapi import HTTPException, status

from backend.audit import log_audit

_EXIT_CLOSURE_PATTERNS = [
    re.compile(r"\b(close|lock|block|seal|shut|barricade|obstruct)\b.{0,24}\bexit\b", re.IGNORECASE),
    re.compile(r"\bexit\b.{0,24}\b(close|closed|lock|locked|block|blocked|seal|sealed|shut)\b", re.IGNORECASE),
    re.compile(r"\b(lock|seal|weld)\b.{0,20}\bgate\b", re.IGNORECASE),
    re.compile(r"\bclose\s+all\s+gates\b", re.IGNORECASE),
]


class ExitClosureGuardError(HTTPException):
    def __init__(self, detail: str) -> None:
        super().__init__(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)


def guard_no_exit_closure(
    instruction: str,
    target: str = "",
    actor: str = "system",
    role: str = "system",
) -> None:
    """Reject any order that attempts to close, lock, block, or target an emergency exit."""
    text = f"{instruction or ''} {target or ''}".strip()

    if target and "exit" in target.lower():
        reason = f"Blocked order targeting emergency exit '{target}'. Exits must remain OPEN."
        log_audit(actor, role, "GUARD_EXIT_CLOSURE", target or "order", {"instruction": instruction, "reason": reason}, "REJECTED")
        raise ExitClosureGuardError(reason)

    for pattern in _EXIT_CLOSURE_PATTERNS:
        if pattern.search(text):
            reason = f"Safety guard rejected exit-closure order: '{instruction}'. Barricades may only meter entry."
            log_audit(actor, role, "GUARD_EXIT_CLOSURE", target or "order", {"instruction": instruction, "reason": reason}, "REJECTED")
            raise ExitClosureGuardError(reason)


def guard_two_approvers(
    existing_approvers: List[str],
    new_approver: str,
    target: str,
    role: str = "announcer",
) -> List[str]:
    """Enforce that a critical public/PA message receives approval from two distinct users."""
    if new_approver in existing_approvers:
        reason = f"User '{new_approver}' already approved '{target}'. A second distinct approver is required."
        log_audit(new_approver, role, "GUARD_TWO_APPROVERS", target, reason, "REJECTED")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=reason,
        )
    return [*existing_approvers, new_approver]
