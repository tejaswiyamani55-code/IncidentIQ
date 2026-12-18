"""Idempotent sample data loader for IncidentIQ demo scenarios."""
from __future__ import annotations

import datetime as dt
import json
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.models import Deployment, Incident, LogEntry

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"


def _parse_ts(value: str | None) -> dt.datetime:
    if not value:
        return dt.datetime.now(dt.timezone.utc)
    parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=dt.timezone.utc)
    return parsed


def seed_sample_data(db: Session, *, force: bool = False) -> dict[str, int]:
    """Load sample deployments, incidents, and logs if the database is empty (or force=True)."""
    existing = db.scalar(select(func.count(Incident.id))) or 0
    if existing > 0 and not force:
        return {"incidents": 0, "logs": 0, "deployments": 0}

    if force:
        db.query(LogEntry).delete()
        db.query(Incident).delete()
        db.query(Deployment).delete()
        db.flush()

    deployments_data = json.loads((SAMPLE_DIR / "deployments.json").read_text(encoding="utf-8"))
    incidents_data = json.loads((SAMPLE_DIR / "incidents.json").read_text(encoding="utf-8"))
    logs_data = json.loads((SAMPLE_DIR / "logs.json").read_text(encoding="utf-8"))

    for item in deployments_data:
        db.add(
            Deployment(
                service=item["service"],
                version=item["version"],
                commit_id=item["commit_id"],
                commit_message=item["commit_message"],
                author=item["author"],
                changed_files=item.get("changed_files", []),
                deployed_at=_parse_ts(item.get("deployed_at")),
            )
        )

    slug_to_id: dict[str, int] = {}
    for item in incidents_data:
        inc = Incident(
            title=item["title"],
            service=item["service"],
            severity=item.get("severity", "high"),
            description=item.get("description", ""),
            source=item.get("source", "simulator"),
            status="open",
            created_at=_parse_ts(item.get("created_at")),
        )
        db.add(inc)
        db.flush()
        if "key" in item:
            slug_to_id[item["key"]] = inc.id

    for entry in logs_data:
        db.add(
            LogEntry(
                incident_id=slug_to_id.get(entry.get("incident_key", "")),
                service=entry["service"],
                level=entry.get("level", "ERROR"),
                message=entry["message"],
                timestamp=_parse_ts(entry.get("timestamp")),
            )
        )

    db.commit()
    return {
        "incidents": len(incidents_data),
        "logs": len(logs_data),
        "deployments": len(deployments_data),
    }
