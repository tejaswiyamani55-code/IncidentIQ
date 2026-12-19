"""Application log ingestion and query routes."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import LogEntry
from backend.schemas import LogCreate, LogOut

router = APIRouter(prefix="/api/logs", tags=["logs"])


@router.get("", response_model=list[LogOut])
def list_logs(
    service: str | None = Query(default=None),
    incident_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[LogEntry]:
    stmt = select(LogEntry).order_by(LogEntry.timestamp.desc(), LogEntry.id.desc())
    if service:
        stmt = stmt.where(LogEntry.service == service)
    if incident_id is not None:
        stmt = stmt.where(LogEntry.incident_id == incident_id)
    return list(db.scalars(stmt.limit(100)).all())


@router.post("", response_model=LogOut, status_code=201)
def create_log(payload: LogCreate, db: Session = Depends(get_db)) -> LogEntry:
    entry = LogEntry(
        incident_id=payload.incident_id,
        service=payload.service,
        level=payload.level,
        message=payload.message,
        timestamp=payload.timestamp or dt.datetime.now(dt.timezone.utc),
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry
