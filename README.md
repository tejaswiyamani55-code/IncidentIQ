# IncidentIQ
An incident-response agent that remembers confirmed root causes and fixes using Hindsight.

## Run (Windows PowerShell, Python 3.12)
    py -3.12 -m venv .venv
    .\.venv\Scripts\python -m pip install -r requirements.txt
    copy .env.example .env      # then add your two API keys
    .\.venv\Scripts\python -m uvicorn app:app
Open http://127.0.0.1:8000

## How Hindsight is used
- **Recall:** before investigating, past incidents matching the service and logs are retrieved.
- **Retain:** only engineer-confirmed causes and fixes are saved, so guesses do not become memory.
- The memory switch shows the same incident with and without recall.

## How it works
FastAPI and a single-page dashboard. A Groq model calls tools for logs and changes, with a JSON fallback
if tool calling fails. SQLite keeps the incident records. The agent only recommends; it changes nothing.

## Demo (about 60 seconds)
Use a new HINDSIGHT_BANK name so memory starts empty.
1. Investigate "Payment API returning HTTP 500". Memory has nothing.
2. Resolve and save the confirmed cause and fix.
3. Choose "Checkout payments failing", switch memory off and investigate.
4. Switch memory on, investigate again and compare.

## Limits
Logs and changes are synthetic (scenarios.json). There is no live monitoring, GitHub or MCP integration yet.
