"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, DashboardData, Incident, InvestigationReport } from "@/lib/api";

const SEVERITY_COLOR: Record<string, string> = {
  critical: "#ef4444",
  high: "#f59e0b",
  medium: "#38bdf8",
  low: "#9aa7cc",
};

const cardStyle: React.CSSProperties = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: 16,
};

const badge = (bg: string, fg = "#fff"): React.CSSProperties => ({
  display: "inline-block",
  padding: "2px 8px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  background: bg,
  color: fg,
  textTransform: "uppercase",
});

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [useMemory, setUseMemory] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [showNotifs, setShowNotifs] = useState(false);
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);
  const [comparison, setComparison] = useState<
    Record<number, { off?: InvestigationReport; on?: InvestigationReport }>
  >({});

  // Resolution form state
  const [cause, setCause] = useState("");
  const [fix, setFix] = useState("");
  const [outcome, setOutcome] = useState<"successful" | "unsuccessful">("successful");

  // New incident modal/panel state
  const [showNew, setShowNew] = useState(false);
  const [newTitle, setNewTitle] = useState("Payment API returning HTTP 500");
  const [newService, setNewService] = useState("payment-service");
  const [newSeverity, setNewSeverity] = useState("critical");
  const [newDesc, setNewDesc] = useState("Payment requests failing with connection pool exhaustion.");
  const [newLogs, setNewLogs] = useState(
    "Database connection pool exhausted\nUnable to process payment request\nHTTP 500 returned to client"
  );

  const load = useCallback(async () => {
    try {
      const d = await api.getDashboard();
      setData(d);
      setErrorMsg("");
      setSelectedId((prev) => {
        if (prev && d.incidents.some((i) => i.id === prev)) return prev;
        return d.incidents[0]?.id ?? null;
      });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Failed to reach backend API");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected: Incident | null = useMemo(
    () => data?.incidents.find((i) => i.id === selectedId) ?? null,
    [data, selectedId]
  );

  const serviceDeployments = useMemo(() => {
    if (!data || !selected) return data?.deployments ?? [];
    return data.deployments.filter((d) => d.service === selected.service);
  }, [data, selected]);

  useEffect(() => {
    if (!selected) return;
    setCause(
      selected.confirmed_cause ||
        selected.investigation_report?.root_cause_hypotheses?.[0]?.cause ||
        ""
    );
    setFix(selected.confirmed_fix || "");
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleInvestigate() {
    if (!selected) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg(
      useMemory
        ? "Recalling Hindsight memory and running Groq investigation..."
        : "Running Groq investigation WITHOUT Hindsight memory..."
    );
    try {
      const updated = await api.investigateIncident(selected.id, useMemory);
      if (updated.investigation_report) {
        setComparison((prev) => ({
          ...prev,
          [selected.id]: {
            ...prev[selected.id],
            [useMemory ? "on" : "off"]: updated.investigation_report!,
          },
        }));
      }
      await load();
      setStatusMsg("Investigation complete.");
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Investigation failed");
      setStatusMsg("");
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("Saving confirmed resolution to PostgreSQL and Hindsight memory...");
    try {
      await api.resolveIncident(selected.id, { cause, fix, outcome });
      await load();
      const notifTitle = `Incident #${selected.id} resolved`;
      const notifBody = `${selected.title} — saved to Hindsight Cloud & team notified.`;
      setToast({ title: notifTitle, message: notifBody });
      setTimeout(() => setToast(null), 6000);
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        new Notification(notifTitle, { body: notifBody });
      }
      setStatusMsg("Incident resolved, retained in Hindsight Cloud, and notification sent.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to resolve incident");
      setStatusMsg("");
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.markAllNotificationsRead();
      await load();
    } catch {
      // ignore transient error
    }
  }

  async function handleCreateIncident(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg("");
    try {
      const created = await api.createIncident({
        title: newTitle,
        service: newService,
        severity: newSeverity,
        description: newDesc,
        logs: newLogs.split("\n").filter((l) => l.trim()),
      });
      setShowNew(false);
      await load();
      setSelectedId(created.id);
      setStatusMsg(`Created incident #${created.id}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create incident");
    } finally {
      setBusy(false);
    }
  }

  async function handleResetDemo() {
    setBusy(true);
    setErrorMsg("");
    try {
      await api.seedDemo(true);
      await load();
      setStatusMsg("Demo incidents, logs, and deployments reset.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to reset demo");
    } finally {
      setBusy(false);
    }
  }

  const report = selected?.investigation_report;

  return (
    <main style={{ maxWidth: 1320, margin: "0 auto", padding: "24px 20px 60px" }}>
      {/* Header */}
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 28 }}>IncidentIQ</h1>
          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 14 }}>
            Read-only AI incident investigator powered by <strong>Hindsight Cloud</strong> +{" "}
            <strong>Groq</strong> + <strong>PostgreSQL</strong>
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", position: "relative" }}>
          <button
            onClick={() => {
              setShowNotifs((v) => !v);
              if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
                Notification.requestPermission().catch(() => {});
              }
            }}
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: "9px 14px",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Notifications ({data?.stats.unread_notifications ?? 0})
          </button>
          <button
            onClick={() => setShowNew((v) => !v)}
            style={{
              background: "var(--accent)",
              border: 0,
              borderRadius: 8,
              padding: "9px 14px",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            {showNew ? "Close Form" : "+ Trigger Incident"}
          </button>
          <button
            onClick={handleResetDemo}
            disabled={busy}
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: "9px 14px",
              cursor: "pointer",
            }}
          >
            Reset Demo Data
          </button>

          {showNotifs && (
            <div
              style={{
                ...cardStyle,
                position: "absolute",
                top: 48,
                right: 0,
                width: 380,
                maxHeight: 360,
                overflowY: "auto",
                zIndex: 50,
                boxShadow: "0 16px 40px rgba(0,0,0,0.45)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <strong>Resolution Notifications</strong>
                <button
                  onClick={handleMarkAllRead}
                  style={{
                    background: "transparent",
                    border: "1px solid var(--border)",
                    borderRadius: 6,
                    padding: "3px 8px",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  Mark all read
                </button>
              </div>
              {data?.notifications?.length ? (
                <div style={{ display: "grid", gap: 8 }}>
                  {data.notifications.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        background: n.is_read ? "transparent" : "var(--accent-soft)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        padding: 10,
                        fontSize: 13,
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>{n.title}</div>
                      <div style={{ color: "var(--muted)", marginTop: 2 }}>{n.message}</div>
                      <div style={{ fontSize: 11, color: "var(--info)", marginTop: 4 }}>
                        {n.channel} · {new Date(n.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>
                  No notifications yet. Resolve an incident to notify the team.
                </p>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Top KPI Stats */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={cardStyle}>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>TOTAL INCIDENTS</div>
          <div style={{ fontSize: 28, fontWeight: 700 }}>
            {data?.stats.total_incidents ?? "—"}
          </div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>OPEN INCIDENTS</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: "var(--warn)" }}>
            {data?.stats.open_incidents ?? "—"}
          </div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: 12, color: "var(--muted)" }}>RESOLVED INCIDENTS</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: "var(--ok)" }}>
            {data?.stats.resolved_incidents ?? "—"}
          </div>
        </div>
      </section>

      {errorMsg && (
        <div
          style={{
            ...cardStyle,
            borderColor: "var(--danger)",
            background: "rgba(239,68,68,0.12)",
            marginBottom: 16,
          }}
        >
          <strong>Error:</strong> {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div
          style={{
            ...cardStyle,
            borderColor: "var(--accent)",
            background: "var(--accent-soft)",
            marginBottom: 16,
          }}
        >
          {statusMsg}
        </div>
      )}

      {/* Create Incident Form */}
      {showNew && (
        <form onSubmit={handleCreateIncident} style={{ ...cardStyle, marginBottom: 18 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>Simulate / Ingest New Incident</h2>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 10 }}>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Incident title"
              required
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 8,
              }}
            />
            <input
              value={newService}
              onChange={(e) => setNewService(e.target.value)}
              placeholder="Service"
              required
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 8,
              }}
            />
            <select
              value={newSeverity}
              onChange={(e) => setNewSeverity(e.target.value)}
              style={{
                background: "var(--surface-2)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: 8,
              }}
            >
              <option value="critical">critical</option>
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
            </select>
          </div>
          <input
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Description"
            style={{
              width: "100%",
              marginTop: 10,
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: 8,
            }}
          />
          <textarea
            rows={3}
            value={newLogs}
            onChange={(e) => setNewLogs(e.target.value)}
            placeholder="One log line per row"
            style={{
              width: "100%",
              marginTop: 10,
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: 8,
            }}
          />
          <button
            type="submit"
            disabled={busy}
            style={{
              marginTop: 10,
              background: "var(--accent)",
              border: 0,
              borderRadius: 8,
              padding: "8px 14px",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Create Incident
          </button>
        </form>
      )}

      {/* Main Split View */}
      <div style={{ display: "grid", gridTemplateColumns: "330px 1fr", gap: 18, alignItems: "start" }}>
        {/* Left: Incident Timeline */}
        <aside style={cardStyle}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Incident Timeline</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {data?.incidents.map((inc) => {
              const active = inc.id === selected?.id;
              return (
                <button
                  key={inc.id}
                  onClick={() => setSelectedId(inc.id)}
                  style={{
                    textAlign: "left",
                    background: active ? "var(--surface-2)" : "transparent",
                    border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
                    borderRadius: 8,
                    padding: 10,
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                    <span style={badge(SEVERITY_COLOR[inc.severity] || "#64748b")}>
                      {inc.severity}
                    </span>
                    <span
                      style={badge(
                        inc.status === "resolved" ? "rgba(34,197,94,0.2)" : "rgba(245,158,11,0.2)",
                        inc.status === "resolved" ? "var(--ok)" : "var(--warn)"
                      )}
                    >
                      {inc.status}
                    </span>
                  </div>
                  <div style={{ fontWeight: 600, marginTop: 6 }}>
                    #{inc.id} {inc.title}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                    {inc.service} · {new Date(inc.created_at).toLocaleString()}
                  </div>
                </button>
              );
            })}
            {!data?.incidents.length && (
              <p style={{ color: "var(--muted)", fontSize: 14 }}>No incidents found.</p>
            )}
          </div>
        </aside>

        {/* Right: Active Incident Workspace */}
        {selected ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Action Bar */}
            <section style={cardStyle}>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: 12,
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={badge(SEVERITY_COLOR[selected.severity] || "#64748b")}>
                      {selected.severity}
                    </span>
                    <span style={{ color: "var(--muted)", fontSize: 13 }}>
                      {selected.service} · source: {selected.source}
                    </span>
                  </div>
                  <h2 style={{ margin: "6px 0 4px", fontSize: 22 }}>
                    #{selected.id} {selected.title}
                  </h2>
                  <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
                    {selected.description}
                  </p>
                </div>

                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                    <input
                      type="checkbox"
                      checked={useMemory}
                      onChange={(e) => setUseMemory(e.target.checked)}
                    />
                    Use Hindsight Memory (Before / After toggle)
                  </label>
                  <button
                    onClick={handleInvestigate}
                    disabled={busy}
                    style={{
                      background: "var(--accent)",
                      border: 0,
                      borderRadius: 8,
                      padding: "10px 16px",
                      cursor: "pointer",
                      fontWeight: 700,
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    {busy ? "Investigating..." : "Run AI Investigation"}
                  </button>
                </div>
              </div>
            </section>

            {/* Hindsight Memory Evidence */}
            <section
              style={{
                ...cardStyle,
                borderLeft: "5px solid var(--accent)",
                background: "linear-gradient(135deg, var(--surface) 0%, #171c3d 100%)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: 16 }}>Hindsight Memory Evidence</h3>
                <span style={badge(selected.used_memory ? "var(--accent)" : "#334155")}>
                  {selected.used_memory ? "Memory ON" : "Memory OFF"}
                </span>
              </div>
              {selected.memory_recalled && selected.memory_recalled.length > 0 ? (
                <ul style={{ margin: "10px 0", paddingLeft: 20 }}>
                  {selected.memory_recalled.map((m, idx) => (
                    <li key={idx} style={{ marginBottom: 6, fontSize: 14 }}>
                      {m}
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: "var(--muted)", fontSize: 14, margin: "10px 0" }}>
                  {report
                    ? selected.used_memory
                      ? "No matching past incidents recalled from Hindsight yet."
                      : "Hindsight memory was switched OFF for this investigation."
                    : "Run an investigation to query Hindsight Cloud."}
                </p>
              )}
              {report?.memory_used && (
                <div style={{ fontSize: 13, color: "var(--info)" }}>
                  <strong>How memory shaped this analysis:</strong> {report.memory_used}
                </div>
              )}
            </section>

            {/* Before vs After Hindsight Comparison (when both OFF and ON runs exist) */}
            {comparison[selected.id]?.off && comparison[selected.id]?.on && (
              <section style={cardStyle}>
                <h3 style={{ marginTop: 0, fontSize: 16 }}>
                  Before vs. After Hindsight Comparison
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div style={{ background: "var(--surface-2)", padding: 12, borderRadius: 8 }}>
                    <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 700 }}>
                      BEFORE (MEMORY OFF)
                    </div>
                    <p style={{ fontSize: 13 }}>{comparison[selected.id].off?.summary}</p>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      Top step: {comparison[selected.id].off?.recommended_steps?.[0] || "—"}
                    </div>
                  </div>
                  <div
                    style={{
                      background: "var(--accent-soft)",
                      border: "1px solid var(--accent)",
                      padding: 12,
                      borderRadius: 8,
                    }}
                  >
                    <div style={{ fontSize: 12, color: "var(--accent)", fontWeight: 700 }}>
                      AFTER (HINDSIGHT MEMORY ON)
                    </div>
                    <p style={{ fontSize: 13 }}>{comparison[selected.id].on?.summary}</p>
                    <div style={{ fontSize: 12, color: "var(--info)" }}>
                      Top step: {comparison[selected.id].on?.recommended_steps?.[0] || "—"}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* AI Investigation Output */}
            {report && (
              <section style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>AI Root-Cause Hypotheses</h3>
                  <span style={badge("rgba(56,189,248,0.18)", "var(--info)")}>
                    Read-only · Human approval required
                  </span>
                </div>
                <p style={{ marginTop: 8 }}>{report.summary}</p>

                <div style={{ display: "grid", gap: 10 }}>
                  {report.root_cause_hypotheses?.map((h, idx) => (
                    <div
                      key={idx}
                      style={{
                        background: "var(--surface-2)",
                        borderRadius: 8,
                        padding: 12,
                        border: "1px solid var(--border)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <strong>{h.cause}</strong>
                        <span style={badge("#334155")}>{h.confidence} confidence</span>
                      </div>
                      <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13, color: "var(--muted)" }}>
                        {h.evidence?.map((ev, i) => (
                          <li key={i}>{ev}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                {report.similar_past_incidents?.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <h4 style={{ margin: "0 0 6px", fontSize: 14 }}>Similar Historical Incidents</h4>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
                      {report.similar_past_incidents.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div style={{ marginTop: 14 }}>
                  <h4 style={{ margin: "0 0 6px", fontSize: 14 }}>
                    Recommended Investigation Steps
                  </h4>
                  <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14 }}>
                    {report.recommended_steps?.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div style={{ marginTop: 10, fontSize: 12, color: "var(--muted)" }}>
                  Agent tool trace: {report.tool_trace?.join(" → ") || "none"}
                </div>
              </section>
            )}

            {/* Logs & Deployments side by side */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <section style={cardStyle}>
                <h3 style={{ marginTop: 0, fontSize: 16 }}>Current Logs</h3>
                <pre
                  style={{
                    margin: 0,
                    fontSize: 12,
                    background: "var(--surface-2)",
                    padding: 12,
                    borderRadius: 8,
                    overflowX: "auto",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {selected.logs.length
                    ? selected.logs
                        .map(
                          (l) =>
                            `${new Date(l.timestamp).toISOString()} [${l.level}] ${l.service}: ${l.message}`
                        )
                        .join("\n")
                    : "No logs attached."}
                </pre>
              </section>

              <section style={cardStyle}>
                <h3 style={{ marginTop: 0, fontSize: 16 }}>Recent Deployments</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {serviceDeployments.map((d) => (
                    <div
                      key={d.id}
                      style={{
                        background: "var(--surface-2)",
                        padding: 10,
                        borderRadius: 8,
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <strong>{d.version}</strong> · <code>{d.commit_id}</code> by {d.author}
                      </div>
                      <div style={{ color: "var(--muted)", marginTop: 2 }}>{d.commit_message}</div>
                      <div style={{ color: "var(--info)", fontSize: 12, marginTop: 4 }}>
                        Files: {d.changed_files.join(", ") || "—"}
                      </div>
                    </div>
                  ))}
                  {!serviceDeployments.length && (
                    <p style={{ color: "var(--muted)", fontSize: 14 }}>No deployments recorded.</p>
                  )}
                </div>
              </section>
            </div>

            {/* Resolve & Retain to Hindsight */}
            <section style={cardStyle}>
              <h3 style={{ marginTop: 0, fontSize: 16 }}>
                Confirm Resolution &amp; Save to Hindsight Memory
              </h3>
              {selected.status === "resolved" ? (
                <div style={{ fontSize: 14 }}>
                  <p style={{ color: "var(--ok)", fontWeight: 600, marginTop: 0 }}>
                    Resolved ({selected.resolution_outcome}) · Retained to Hindsight:{" "}
                    {selected.retained_to_memory ? "Yes" : "No"}
                  </p>
                  <p>
                    <strong>Confirmed Root Cause:</strong> {selected.confirmed_cause}
                  </p>
                  <p style={{ marginBottom: 0 }}>
                    <strong>Confirmed Fix:</strong> {selected.confirmed_fix}
                  </p>
                </div>
              ) : (
                <form onSubmit={handleResolve} style={{ display: "grid", gap: 10 }}>
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    value={cause}
                    onChange={(e) => setCause(e.target.value)}
                    placeholder="Engineer-confirmed root cause (e.g., pool_size=5 in config/database.py)"
                    style={{
                      background: "var(--surface-2)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: 10,
                    }}
                  />
                  <textarea
                    rows={2}
                    required
                    minLength={5}
                    value={fix}
                    onChange={(e) => setFix(e.target.value)}
                    placeholder="Actual fix that worked (e.g., restore pool_size=25 and redeploy)"
                    style={{
                      background: "var(--surface-2)",
                      border: "1px solid var(--border)",
                      borderRadius: 8,
                      padding: 10,
                    }}
                  />
                  <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <select
                      value={outcome}
                      onChange={(e) =>
                        setOutcome(e.target.value as "successful" | "unsuccessful")
                      }
                      style={{
                        background: "var(--surface-2)",
                        border: "1px solid var(--border)",
                        borderRadius: 8,
                        padding: 8,
                      }}
                    >
                      <option value="successful">Outcome: Successful</option>
                      <option value="unsuccessful">Outcome: Unsuccessful</option>
                    </select>
                    <button
                      type="submit"
                      disabled={busy}
                      style={{
                        background: "var(--ok)",
                        color: "#052e16",
                        border: 0,
                        borderRadius: 8,
                        padding: "9px 16px",
                        cursor: "pointer",
                        fontWeight: 700,
                      }}
                    >
                      Resolve &amp; Save to Hindsight
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        ) : (
          <section style={cardStyle}>Select an incident from the timeline.</section>
        )}
      </div>

      {toast && (
        <div
          role="status"
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            maxWidth: 380,
            background: "#052e16",
            border: "1px solid var(--ok)",
            color: "#ecfdf5",
            borderRadius: 10,
            padding: "12px 16px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
            zIndex: 60,
          }}
        >
          <div style={{ fontWeight: 700 }}>{toast.title}</div>
          <div style={{ fontSize: 13, marginTop: 2 }}>{toast.message}</div>
        </div>
      )}
    </main>
  );
}
