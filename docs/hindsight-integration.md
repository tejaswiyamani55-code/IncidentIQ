# Hindsight Integration

IncidentIQ uses **Hindsight Cloud** (`hindsight-client==1.3.2`) as its persistent memory layer in `backend/services/hindsight_service.py`.

## Memory Operations

### 1. Recall (`recall_incidents`)
Before Groq investigates an open incident, `POST /api/incidents/{id}/investigate` queries Hindsight with the service name, incident title, and recent error logs:
- `client.recall(bank_id=BANK, query=query, max_tokens=2000)`
- Returned memories are passed to the Groq investigation agent **and** displayed directly in the **Hindsight Memory Evidence** panel on the dashboard.
- The **Use Hindsight Memory** toggle lets you run the same incident with memory OFF vs. ON for a clear before-and-after comparison.

### 2. Retain (`retain_resolution`)
When an engineer confirms the root cause and fix via `POST /api/incidents/{id}/resolve`, IncidentIQ stores a structured postmortem in Hindsight:
- Service, incident title, timestamp, symptoms
- Relevant deployment / commit
- Engineer-confirmed root cause & recovery procedure
- Outcome (`successful` or `unsuccessful`)

Using `context="confirmed incident postmortem"` ensures only verified resolutions enter long-term memory.
