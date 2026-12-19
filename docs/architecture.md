# IncidentIQ Architecture

IncidentIQ separates **structured operational state** (PostgreSQL) from **long-term experiential memory** (Hindsight Cloud) and **reasoning** (Groq).

```text
Incident Sources (Simulator / API / Logs / Deployments / GitHub)
        │
        ▼
FastAPI Backend (backend/main.py)
  ├── PostgreSQL (SQLAlchemy): incidents, logs, deployments
  ├── Hindsight Cloud: recall past postmortems & retain confirmed fixes
  └── Groq Investigation Agent: tool-calling over logs, deployments, commits + memory
        │
        ▼
Next.js Dashboard (frontend/)
  ├── KPI summary (Total / Open / Resolved) & Incident Timeline
  ├── Hindsight Memory Evidence + Before/After Toggle
  └── Human-in-the-loop Resolution -> Retain to Hindsight
```

## Design Principles

1. **Read-only investigation:** The agent never modifies production infrastructure. It returns hypotheses, supporting evidence, and recommended steps with `requires_human_approval: true`.
2. **Evidence vs. assumptions:** Past memories are only applied when symptoms match current logs and deployments.
3. **Human-verified memory:** Only engineer-confirmed root causes and fixes are retained into Hindsight, preventing AI hallucinations from polluting long-term memory.
