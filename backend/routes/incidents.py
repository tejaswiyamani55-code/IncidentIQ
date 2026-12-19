"""Incident lifecycle, AI investigation, and Hindsight resolution routes."""
from __future__ import annotations

import datetime as dt
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.database import get_db
from backend.models import Deployment, Incident, LogEntry
from backend.schemas import IncidentCreate, IncidentOut, InvestigateRequest, ResolveRequest
from backend.services.github_service import fetch_recent_commits
from backend.services.hindsight_service import recall_incidents, retain_resolution
from backend.services.investigation_agent import run_investigation
from backend.services.notification_service import notify_incident_resolved

router = APIRouter(prefix="/api/incidents", tags=["incidents"])


def _get_incident_or_404(db: Session, incident_id: int) -> Incident:
    stmt = (
        select(Incident)
        .options(selectinload(Incident.logs))
        .where(Incident.id == incident_id)
    )
    incident = db.scalar(stmt)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


@router.get("", response_model=list[IncidentOut])
def list_incidents(db: Session = Depends(get_db)) -> list[Incident]:
    stmt = select(Incident).options(selectinload(Incident.logs)).order_by(Incident.created_at.desc(), Incident.id.desc())
    return list(db.scalars(stmt).all())


@router.post("", response_model=IncidentOut, status_code=201)
def create_incident(payload: IncidentCreate, db: Session = Depends(get_db)) -> Incident:
    incident = Incident(
        title=payload.title,
        service=payload.service,
        severity=payload.severity,
        description=payload.description,
        source=payload.source,
        status="open",
    )
    db.add(incident)
    db.flush()

    for line in payload.logs:
        if line.strip():
            db.add(
                LogEntry(
                    incident_id=incident.id,
                    service=payload.service,
                    level="ERROR",
                    message=line.strip(),
                )
            )
    db.commit()
    return _get_incident_or_404(db, incident.id)


@router.get("/{incident_id}", response_model=IncidentOut)
def get_incident(incident_id: int, db: Session = Depends(get_db)) -> Incident:
    return _get_incident_or_404(db, incident_id)


@router.post("/{incident_id}/investigate", response_model=IncidentOut)
def investigate_incident(
    incident_id: int,
    payload: InvestigateRequest,
    db: Session = Depends(get_db),
) -> Incident:
    incident = _get_incident_or_404(db, incident_id)
    log_lines = [
        f"{entry.timestamp.isoformat()} {entry.level} {entry.service}: {entry.message}"
        for entry in incident.logs
    ]
    if not log_lines:
        service_logs = db.scalars(
            select(LogEntry)
            .where(LogEntry.service == incident.service)
            .order_by(LogEntry.timestamp.desc())
            .limit(15)
        ).all()
        log_lines = [
            f"{entry.timestamp.isoformat()} {entry.level} {entry.service}: {entry.message}"
            for entry in service_logs
        ]

    deployments_rows = db.scalars(
        select(Deployment)
        .where(Deployment.service == incident.service)
        .order_by(Deployment.deployed_at.desc())
        .limit(5)
    ).all()
    deployments: list[dict[str, Any]] = [
        {
            "version": d.version,
            "commit_id": d.commit_id,
            "commit_message": d.commit_message,
            "author": d.author,
            "changed_files": d.changed_files,
            "deployed_at": d.deployed_at.isoformat(),
        }
        for d in deployments_rows
    ]

    github_commits = fetch_recent_commits()
    memories: list[str] = []
    if payload.use_memory:
        query = f"{incident.service}: {incident.title}. {' '.join(log_lines)}"
        try:
            memories = recall_incidents(query)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Hindsight recall failed: {exc}") from exc

    try:
        report = run_investigation(
            incident_title=incident.title,
            service=incident.service,
            severity=incident.severity,
            description=incident.description,
            logs=log_lines,
            deployments=deployments,
            github_commits=github_commits,
            memories=memories,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Investigation failed: {type(exc).__name__}: {exc}",
        ) from exc

    incident.investigation_report = report
    incident.memory_recalled = memories
    incident.used_memory = payload.use_memory
    db.commit()
    return _get_incident_or_404(db, incident.id)


@router.post("/{incident_id}/resolve", response_model=IncidentOut)
def resolve_incident(
    incident_id: int,
    payload: ResolveRequest,
    db: Session = Depends(get_db),
) -> Incident:
    incident = _get_incident_or_404(db, incident_id)
    now = dt.datetime.now(dt.timezone.utc)
    symptoms = " ".join(entry.message for entry in incident.logs) or incident.description or incident.title

    latest_dep = db.scalar(
        select(Deployment)
        .where(Deployment.service == incident.service)
        .order_by(Deployment.deployed_at.desc())
        .limit(1)
    )
    dep_info = (
        f"{latest_dep.version} ({latest_dep.commit_id}: {latest_dep.commit_message})"
        if latest_dep
        else "none recorded"
    )

    try:
        retain_resolution(
            incident_id=incident.id,
            title=incident.title,
            service=incident.service,
            symptoms=symptoms,
            confirmed_cause=payload.cause,
            confirmed_fix=payload.fix,
            deployment_info=dep_info,
            outcome=payload.outcome,
            timestamp=now.isoformat(timespec="seconds"),
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Not saved to Hindsight: {exc}") from exc

    incident.status = "resolved"
    incident.resolved_at = now
    incident.confirmed_cause = payload.cause
    incident.confirmed_fix = payload.fix
    incident.resolution_outcome = payload.outcome
    incident.retained_to_memory = True
    notify_incident_resolved(
        db,
        incident,
        cause=payload.cause,
        fix=payload.fix,
        outcome=payload.outcome,
    )
    db.commit()
    return _get_incident_or_404(db, incident.id)
