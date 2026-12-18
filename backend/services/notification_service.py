"""Notification service for IncidentIQ (persisted dashboard alerts + optional webhook)."""
from __future__ import annotations

import os

import httpx
from sqlalchemy.orm import Session

from backend.models import Incident, Notification


def notify_incident_resolved(
    db: Session,
    incident: Incident,
    *,
    cause: str,
    fix: str,
    outcome: str,
) -> Notification:
    """Create a persisted notification and optionally post to NOTIFICATION_WEBHOOK_URL."""
    title = f"Incident #{incident.id} resolved ({incident.service})"
    message = (
        f"{incident.title} — Outcome: {outcome}. "
        f"Root cause: {cause}. Fix: {fix}. Saved to Hindsight Cloud."
    )

    webhook_url = os.getenv("NOTIFICATION_WEBHOOK_URL", "").strip()
    delivered_external = False
    channel = "dashboard"

    if webhook_url:
        try:
            with httpx.Client(timeout=4.0) as client:
                resp = client.post(
                    webhook_url,
                    json={"text": f"[{title}] {message}", "title": title, "message": message},
                )
                resp.raise_for_status()
            delivered_external = True
            channel = "dashboard+webhook"
        except Exception as exc:
            print(f"Webhook notification failed (continuing with dashboard notification): {exc}")

    notif = Notification(
        incident_id=incident.id,
        channel=channel,
        title=title,
        message=message,
        delivered_external=delivered_external,
        is_read=False,
    )
    db.add(notif)
    return notif
