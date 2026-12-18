"""SQLAlchemy ORM models for incidents, logs, and deployments."""
from __future__ import annotations

import datetime as dt
from typing import Any, Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


def _utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class Incident(Base):
    """Structured incident record stored in PostgreSQL."""

    __tablename__ = "incidents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    service: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(32), nullable=False, default="high")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    source: Mapped[str] = mapped_column(String(80), nullable=False, default="simulator")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="open", index=True)

    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    resolved_at: Mapped[Optional[dt.datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # AI investigation output and Hindsight memory trace
    investigation_report: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    memory_recalled: Mapped[Optional[list[str]]] = mapped_column(JSON, nullable=True)
    used_memory: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Engineer-confirmed resolution (read-only agent never auto-applies changes)
    confirmed_cause: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    confirmed_fix: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    resolution_outcome: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    retained_to_memory: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    logs: Mapped[list["LogEntry"]] = relationship(
        "LogEntry", back_populates="incident", cascade="all, delete-orphan"
    )


class LogEntry(Base):
    """Application log line associated with a service and optionally an incident."""

    __tablename__ = "logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    incident_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=True, index=True
    )
    service: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    level: Mapped[str] = mapped_column(String(20), nullable=False, default="ERROR")
    message: Mapped[str] = mapped_column(Text, nullable=False)
    timestamp: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    incident: Mapped[Optional[Incident]] = relationship("Incident", back_populates="logs")


class Deployment(Base):
    """Recent deployment and commit change history for a service."""

    __tablename__ = "deployments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    service: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    version: Mapped[str] = mapped_column(String(64), nullable=False)
    commit_id: Mapped[str] = mapped_column(String(64), nullable=False)
    commit_message: Mapped[str] = mapped_column(Text, nullable=False)
    author: Mapped[str] = mapped_column(String(120), nullable=False)
    changed_files: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    deployed_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class Notification(Base):
    """User/team notification emitted when an incident is resolved and retained."""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    incident_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    channel: Mapped[str] = mapped_column(String(40), nullable=False, default="dashboard")
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    delivered_external: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
