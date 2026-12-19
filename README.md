# IncidentIQ

An AI-powered incident investigation and memory platform for engineering and DevOps teams. IncidentIQ combines **FastAPI**, **PostgreSQL**, **Groq**, **Hindsight Cloud**, and **Next.js** so the investigation agent becomes more knowledgeable every time an incident is resolved.

## Project Structure

- `backend/` — FastAPI app, SQLAlchemy models, PostgreSQL setup, Hindsight & Groq services, and API routes
- `frontend/` — Next.js App Router dashboard with KPI cards, timeline, logs, deployments, Hindsight memory evidence, and resolution workflow
- `sample_data/` — Seeded incidents, logs, and deployments for the payment-service demo
- `docs/` — Architecture, setup, and Hindsight integration guides
- `docker-compose.yml` — Local PostgreSQL 16 container

## Quick Start (Windows PowerShell)

1. **Start PostgreSQL:**
   ```powershell
   docker compose up -d
   ```
2. **Start Backend:**
   ```powershell
   cd backend
   py -3.12 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
3. **Start Frontend:**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
4. Open `http://localhost:3000`.

## 60–90 Second Demo Flow (Before & After Memory)

1. Use a fresh `HINDSIGHT_BANK` in `backend/.env` (e.g. `incidentiq-demo1`).
2. Select **#1 Payment API returning HTTP 500** and click **Run AI Investigation**. Hindsight has no prior memory yet.
3. Under **Confirm Resolution & Save to Hindsight Memory**, confirm the root cause (`pool_size=5, max_overflow=0` in `config/database.py`) and fix (`restore pool_size=25, max_overflow=15`), then click **Resolve & Save to Hindsight**.
4. Select **#2 Checkout payments failing**, uncheck **Use Hindsight Memory**, and run investigation (baseline).
5. Check **Use Hindsight Memory**, run investigation again, and compare how Hindsight recalls the earlier `payment-service` postmortem and sharpens the recommendation.

## Documentation

- [Architecture](docs/architecture.md)
- [Setup Guide](docs/setup.md)
- [Hindsight Integration](docs/hindsight-integration.md)
