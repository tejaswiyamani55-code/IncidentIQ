"""Deployment and code-change history routes."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Deployment
from backend.schemas import DeploymentCreate, DeploymentOut

router = APIRouter(prefix="/api/deployments", tags=["deployments"])


@router.get("", response_model=list[DeploymentOut])
def list_deployments(
    service: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[Deployment]:
    stmt = select(Deployment).order_by(Deployment.deployed_at.desc(), Deployment.id.desc())
    if service:
        stmt = stmt.where(Deployment.service == service)
    return list(db.scalars(stmt.limit(50)).all())


@router.post("", response_model=DeploymentOut, status_code=201)
def create_deployment(payload: DeploymentCreate, db: Session = Depends(get_db)) -> Deployment:
    dep = Deployment(
        service=payload.service,
        version=payload.version,
        commit_id=payload.commit_id,
        commit_message=payload.commit_message,
        author=payload.author,
        changed_files=payload.changed_files,
        deployed_at=payload.deployed_at or dt.datetime.now(dt.timezone.utc),
    )
    db.add(dep)
    db.commit()
    db.refresh(dep)
    return dep
