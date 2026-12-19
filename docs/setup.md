# IncidentIQ Setup Guide (Windows PowerShell)

## 1. Prerequisites
- Python 3.12
- Node.js LTS (v20+) & npm
- Docker Desktop (for PostgreSQL)
- Groq API key (`https://console.groq.com/`)
- Hindsight Cloud API key (`https://ui.hindsight.vectorize.io/`)

## 2. Start PostgreSQL
From the repository root:

```powershell
docker compose up -d
```

## 3. Configure & Run Backend
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env   # Fill in GROQ_API_KEY and HINDSIGHT_API_KEY
uvicorn main:app --reload --port 8000
```

On startup, FastAPI creates the PostgreSQL tables and seeds `sample_data/` automatically if the database is empty.

## 4. Configure & Run Frontend
In a second PowerShell terminal from the repository root:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.
