"""Hindsight Cloud persistent memory integration (recall & retain)."""
from __future__ import annotations

import os
from typing import Any

from hindsight_client import Hindsight


def _get_client() -> tuple[Hindsight, str]:
    base_url = os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.vectorize.io")
    api_key = os.getenv("HINDSIGHT_API_KEY", "")
    bank_id = os.getenv("HINDSIGHT_BANK", "incidentiq-memory")
    if not api_key:
        raise RuntimeError("HINDSIGHT_API_KEY is not configured")
    return Hindsight(base_url=base_url, api_key=api_key), bank_id


def recall_incidents(query: str, max_tokens: int = 2000, limit: int = 8) -> list[str]:
    """Recall relevant past incident memories from Hindsight."""
    client, bank_id = _get_client()
    try:
        response: Any = client.recall(bank_id=bank_id, query=query, max_tokens=max_tokens)
        results = getattr(response, "results", []) or []
        return [r.text for r in results[:limit] if getattr(r, "text", None)]
    finally:
        client.close()


def retain_resolution(
    *,
    incident_id: int,
    title: str,
    service: str,
    symptoms: str,
    confirmed_cause: str,
    confirmed_fix: str,
    deployment_info: str,
    outcome: str,
    timestamp: str,
) -> None:
    """Retain an engineer-confirmed incident postmortem in Hindsight."""
    note = (
        f"Resolved incident #{incident_id} on {service}: {title}. "
        f"Timestamp: {timestamp}. "
        f"Symptoms: {symptoms}. "
        f"Relevant deployment/change: {deployment_info}. "
        f"Engineer-confirmed root cause: {confirmed_cause}. "
        f"Recovery procedure: {confirmed_fix}. "
        f"Outcome: {outcome}."
    )
    client, bank_id = _get_client()
    try:
        client.retain(
            bank_id=bank_id,
            content=note,
            context="confirmed incident postmortem",
            document_id=f"incident-{incident_id}-{timestamp}",
        )
    finally:
        client.close()
