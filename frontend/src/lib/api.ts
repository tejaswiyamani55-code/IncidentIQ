export interface LogEntry {
  id: number;
  incident_id: number | null;
  service: string;
  level: string;
  message: string;
  timestamp: string;
}

export interface Deployment {
  id: number;
  service: string;
  version: string;
  commit_id: string;
  commit_message: string;
  author: string;
  changed_files: string[];
  deployed_at: string;
}

export interface Hypothesis {
  cause: string;
  confidence: string;
  evidence: string[];
}

export interface InvestigationReport {
  summary: string;
  root_cause_hypotheses: Hypothesis[];
  similar_past_incidents: string[];
  recommended_steps: string[];
  memory_used?: string;
  requires_human_approval?: boolean;
  tool_trace?: string[];
}

export interface Incident {
  id: number;
  title: string;
  service: string;
  severity: "low" | "medium" | "high" | "critical" | string;
  description: string;
  source: string;
  status: "open" | "resolved" | string;
  created_at: string;
  resolved_at: string | null;
  investigation_report: InvestigationReport | null;
  memory_recalled: string[] | null;
  used_memory: boolean;
  confirmed_cause: string | null;
  confirmed_fix: string | null;
  resolution_outcome: string | null;
  retained_to_memory: boolean;
  logs: LogEntry[];
}

export interface NotificationItem {
  id: number;
  incident_id: number;
  channel: string;
  title: string;
  message: string;
  delivered_external: boolean;
  is_read: boolean;
  created_at: string;
}

export interface DashboardData {
  stats: {
    total_incidents: number;
    open_incidents: number;
    resolved_incidents: number;
    unread_notifications?: number;
  };
  incidents: Incident[];
  deployments: Deployment[];
  notifications: NotificationItem[];
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(
      typeof body.detail === "string" ? body.detail : `Request failed (${res.status})`
    );
  }
  return res.json();
}

export const api = {
  getDashboard: () => request<DashboardData>("/api/dashboard"),
  seedDemo: (force = false) =>
    request<{ incidents: number; logs: number; deployments: number }>(
      `/api/seed?force=${force}`,
      { method: "POST" }
    ),
  createIncident: (payload: {
    title: string;
    service: string;
    severity: string;
    description: string;
    logs: string[];
  }) =>
    request<Incident>("/api/incidents", {
      method: "POST",
      body: JSON.stringify({ ...payload, source: "dashboard" }),
    }),
  investigateIncident: (id: number, useMemory: boolean) =>
    request<Incident>(`/api/incidents/${id}/investigate`, {
      method: "POST",
      body: JSON.stringify({ use_memory: useMemory }),
    }),
  resolveIncident: (
    id: number,
    payload: { cause: string; fix: string; outcome: "successful" | "unsuccessful" }
  ) =>
    request<Incident>(`/api/incidents/${id}/resolve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  markAllNotificationsRead: () =>
    request<{ ok: boolean }>("/api/notifications/read-all", { method: "POST" }),
};
