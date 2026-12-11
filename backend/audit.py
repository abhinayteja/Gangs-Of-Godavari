"""SQLite-backed immutable audit trail for DRISHTI."""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime
from typing import Any, Dict, List, Optional

from backend import config

_db_lock = threading.RLock()


def _get_conn() -> sqlite3.Connection:
    db_path = config.AUDIT_DB_PATH
    os.makedirs(os.path.dirname(db_path), exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user TEXT NOT NULL,
                    role TEXT NOT NULL,
                    action TEXT NOT NULL,
                    target TEXT NOT NULL,
                    details TEXT NOT NULL,
                    result TEXT NOT NULL,
                    timestamp TEXT NOT NULL
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def log_audit(
    user: str,
    role: str,
    action: str,
    target: str,
    details: Any,
    result: str,
) -> Dict[str, Any]:
    init_db()
    ts = datetime.utcnow().isoformat() + "Z"
    details_str = details if isinstance(details, str) else json.dumps(details, default=str)
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                """
                INSERT INTO audit_logs (user, role, action, target, details, result, timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (user, role, action, target, details_str, result, ts),
            )
            conn.commit()
            row_id = cur.lastrowid
        finally:
            conn.close()
    return {
        "id": row_id,
        "user": user,
        "role": role,
        "action": action,
        "target": target,
        "details": details_str,
        "result": result,
        "timestamp": ts,
    }


def query_audit(action: Optional[str] = None, limit: int = 200) -> List[Dict[str, Any]]:
    init_db()
    with _db_lock:
        conn = _get_conn()
        try:
            if action:
                rows = conn.execute(
                    "SELECT * FROM audit_logs WHERE action LIKE ? ORDER BY id DESC LIMIT ?",
                    (f"%{action}%", limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?",
                    (limit,),
                ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()


def clear_audit() -> None:
    init_db()
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute("DELETE FROM audit_logs")
            conn.commit()
        finally:
            conn.close()
