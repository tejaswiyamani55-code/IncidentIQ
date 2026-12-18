"""FastAPI application entrypoint for IncidentIQ."""
from __future__ import annotations

import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

# Allow running either `uvicorn backend.main:app` (from root) or `uvicorn main:app` (from backend/)
_ROOT_DIR = Path(__file__).resolve().parent.parent
if str(_ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(_ROOT_DIR))

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.database import SessionLocal, get_db, init_db
from backend.models import Deployment, Incident, Notification
from backend.routes import deployments, incidents, logs, notifications
from backend.schemas import DeploymentOut, IncidentOut, NotificationOut
from backend.seed import seed_sample_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_sample_data(db)
    yield


app = FastAPI(title="IncidentIQ API", version="1.0.0", lifespan=lifespan)

_cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(incidents.router)
app.include_router(logs.router)
app.include_router(deployments.router)
app.include_router(notifications.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db)) -> dict:
    inc_rows = list(
        db.scalars(
            select(Incident)
            .options(selectinload(Incident.logs))
            .order_by(Incident.created_at.desc(), Incident.id.desc())
        ).all()
    )
    dep_rows = list(
        db.scalars(select(Deployment).order_by(Deployment.deployed_at.desc(), Deployment.id.desc()).limit(20)).all()
    )
    notif_rows = list(
        db.scalars(select(Notification).order_by(Notification.created_at.desc(), Notification.id.desc()).limit(20)).all()
    )
    total = len(inc_rows)
    open_count = sum(1 for i in inc_rows if i.status == "open")
    resolved_count = sum(1 for i in inc_rows if i.status == "resolved")
    unread_count = sum(1 for n in notif_rows if not n.is_read)
    return {
        "stats": {
            "total_incidents": total,
            "open_incidents": open_count,
            "resolved_incidents": resolved_count,
            "unread_notifications": unread_count,
        },
        "incidents": [IncidentOut.model_validate(i).model_dump() for i in inc_rows],
        "deployments": [DeploymentOut.model_validate(d).model_dump() for d in dep_rows],
        "notifications": [NotificationOut.model_validate(n).model_dump() for n in notif_rows],
    }


@app.post("/api/seed")
def seed(force: bool = False, db: Session = Depends(get_db)) -> dict[str, int]:
    return seed_sample_data(db, force=force)
