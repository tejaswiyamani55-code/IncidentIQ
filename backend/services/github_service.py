"""Optional GitHub commit history fetcher."""
from __future__ import annotations

import os
from typing import Any

import httpx


def fetch_recent_commits(repo: str | None = None, limit: int = 5) -> list[dict[str, Any]]:
    """Fetch recent commits from GitHub if GITHUB_REPO is configured; otherwise return []."""
    target_repo = repo or os.getenv("GITHUB_REPO", "")
    if not target_repo:
        return []
    headers = {"Accept": "application/vnd.github+json"}
    token = os.getenv("GITHUB_TOKEN", "")
    if token:
        headers["Authorization"] = f"Bearer {token}"

    url = f"https://api.github.com/repos/{target_repo}/commits"
    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.get(url, params={"per_page": limit}, headers=headers)
            resp.raise_for_status()
            items = resp.json()
        return [
            {
                "sha": item.get("sha", "")[:8],
                "message": (item.get("commit") or {}).get("message", "").splitlines()[0],
                "author": ((item.get("commit") or {}).get("author") or {}).get("name", "unknown"),
                "date": ((item.get("commit") or {}).get("author") or {}).get("date", ""),
            }
            for item in items
        ]
    except Exception:
        return []
