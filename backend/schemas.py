"""Pydantic request and response schemas for IncidentIQ."""
from __future__ import annotations

import datetime as dt
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class IncidentCreate(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    service: str = Field(min_length=2, max_length=120)
    severity: Literal["low", "medium", "high", "critical"] = "high"
    description: str = ""
    source: str = "simulator"
    logs: list[str] = Field(default_factory=list)


class InvestigateRequest(BaseModel):
    use_memory: bool = True


class ResolveRequest(BaseModel):
    cause: str = Field(min_length=5)
    fix: str = Field(min_length=5)
    outcome: Literal["successful", "unsuccessful"] = "successful"


class LogCreate(BaseModel):
    incident_id: Optional[int] = None
    service: str = Field(min_length=2, max_length=120)
    level: str = "ERROR"
    message: str = Field(min_length=1)
    timestamp: Optional[dt.datetime] = None


class LogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: Optional[int]
    service: str
    level: str
    message: str
    timestamp: dt.datetime


class DeploymentCreate(BaseModel):
    service: str = Field(min_length=2, max_length=120)
    version: str = Field(min_length=1, max_length=64)
    commit_id: str = Field(min_length=4, max_length=64)
    commit_message: str = Field(min_length=1)
    author: str = Field(min_length=1, max_length=120)
    changed_files: list[str] = Field(default_factory=list)
    deployed_at: Optional[dt.datetime] = None


class DeploymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    service: str
    version: str
    commit_id: str
    commit_message: str
    author: str
    changed_files: list[str]
    deployed_at: dt.datetime


class HypothesisOut(BaseModel):
    cause: str
    confidence: str
    evidence: list[str]


class InvestigationReportOut(BaseModel):
    summary: str
    root_cause_hypotheses: list[HypothesisOut]
    similar_past_incidents: list[str]
    recommended_steps: list[str]
    memory_used: str = "none"
    requires_human_approval: bool = True
    tool_trace: list[str] = Field(default_factory=list)


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    service: str
    severity: str
    description: str
    source: str
    status: str
    created_at: dt.datetime
    resolved_at: Optional[dt.datetime]
    investigation_report: Optional[dict[str, Any]]
    memory_recalled: Optional[list[str]]
    used_memory: bool
    confirmed_cause: Optional[str]
    confirmed_fix: Optional[str]
    resolution_outcome: Optional[str]
    retained_to_memory: bool
    logs: list[LogOut] = Field(default_factory=list)


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: int
    channel: str
    title: str
    message: str
    delivered_external: bool
    is_read: bool
    created_at: dt.datetime
