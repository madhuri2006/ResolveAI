"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "resolveai_admin_token";

type Ticket = {
  id: string;
  title: string;
  status: string;
  priority: string;
  category?: string;
  customer?: { name?: string; email?: string };
  assignedAgent?: { name?: string; email?: string };
  firstResponseAt?: string | null;
  responseDueAt?: string | null;
  resolutionDueAt?: string | null;
  createdAt?: string;
};

type Metrics = {
  totalTickets: number;
  onTrack: number;
  atRisk: number;
  breached: number;
  completed: number;
  noDeadline: number;
  responseBreached: number;
  resolutionBreached: number;
  responseMet: number;
  resolutionMet: number;
};

type SlaState = "ON TRACK" | "AT RISK" | "BREACHED" | "COMPLETED" | "NO DEADLINE";

function getSlaState(ticket: Ticket): SlaState {
  const completed = ["RESOLVED", "CLOSED"].includes(
    String(ticket.status).toUpperCase()
  );

  if (completed) return "COMPLETED";

  const now = Date.now();

  const responseDue = ticket.responseDueAt
    ? new Date(ticket.responseDueAt).getTime()
    : null;

  const resolutionDue = ticket.resolutionDueAt
    ? new Date(ticket.resolutionDueAt).getTime()
    : null;

  const firstResponse = ticket.firstResponseAt
    ? new Date(ticket.firstResponseAt).getTime()
    : null;

  const validResponseDue =
    responseDue !== null && Number.isFinite(responseDue);

  const validResolutionDue =
    resolutionDue !== null && Number.isFinite(resolutionDue);

  if (!validResponseDue && !validResolutionDue) {
    return "NO DEADLINE";
  }

  const responseLate = validResponseDue && (
    firstResponse !== null
      ? Number.isFinite(firstResponse) && firstResponse > responseDue
      : now > responseDue
  );

  const resolutionLate =
    validResolutionDue && now > resolutionDue;

  if (responseLate || resolutionLate) return "BREACHED";

  const responseRisk =
    !firstResponse &&
    validResponseDue &&
    responseDue - now <= 60 * 60 * 1000;

  const resolutionRisk =
    validResolutionDue &&
    resolutionDue - now <= 60 * 60 * 1000;

  if (responseRisk || resolutionRisk) return "AT RISK";

  return "ON TRACK";
}

function formatDate(value?: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleString();
}

function StatusBadge({ status }: { status: SlaState }) {
  const colors: Record<SlaState, { background: string; color: string }> = {
    "ON TRACK": { background: "#dcfce7", color: "#166534" },
    "AT RISK": { background: "#fef3c7", color: "#92400e" },
    "BREACHED": { background: "#fee2e2", color: "#991b1b" },
    "COMPLETED": { background: "#dbeafe", color: "#1e40af" },
    "NO DEADLINE": { background: "#f1f5f9", color: "#475569" },
  };

  return (
    <span style={{
      ...colors[status],
      padding: "5px 9px",
      borderRadius: 20,
      fontSize: 11,
      fontWeight: 700,
      whiteSpace: "nowrap",
    }}>
      {status}
    </span>
  );
}

export default function SlaMonitoringPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) throw new Error("Admin session not found. Please sign in again.");

      const headers = { Authorization: `Bearer ${token}` };

      const [ticketResponse, metricsResponse] = await Promise.all([
        fetch(`${API}/tickets`, { headers }),
        fetch(`${API}/admin/sla/metrics`, { headers }),
      ]);

      const ticketData = await ticketResponse.json();
      const metricsData = await metricsResponse.json();

      if (!ticketResponse.ok) {
        throw new Error(ticketData.message || "Unable to load tickets.");
      }

      if (!metricsResponse.ok) {
        throw new Error(metricsData.message || "Unable to load SLA metrics.");
      }

      const ticketList =
        Array.isArray(ticketData.data) ? ticketData.data :
        Array.isArray(ticketData.data?.tickets) ? ticketData.data.tickets :
        Array.isArray(ticketData.data?.data) ? ticketData.data.data : [];

      setTickets(ticketList);
      setMetrics(metricsData.data);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load SLA data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredTickets = tickets.filter((ticket) => {
    const state = getSlaState(ticket);
    const matchesFilter = filter === "ALL" || state === filter;
    const query = search.toLowerCase();

    const matchesSearch =
      (ticket.title || "").toLowerCase().includes(query) ||
      ticket.id.toLowerCase().includes(query) ||
      (ticket.customer?.name || "").toLowerCase().includes(query) ||
      (ticket.assignedAgent?.name || "").toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  const cards = [
    { label: "Total tickets", value: metrics?.totalTickets ?? tickets.length },
    { label: "On track", value: metrics?.onTrack ?? 0 },
    { label: "At risk", value: metrics?.atRisk ?? 0 },
    { label: "Breached", value: metrics?.breached ?? 0 },
    { label: "Completed", value: metrics?.completed ?? 0 },
    { label: "No deadline", value: metrics?.noDeadline ?? 0 },
  ];

  const styles: Record<string, React.CSSProperties> = {
    page: {
      minHeight: "100vh",
      background: "#f4f6fb",
      color: "#182230",
      padding: 30,
      fontFamily: "Arial, sans-serif",
    },
    card: {
      background: "#fff",
      border: "1px solid #e5e9f0",
      borderRadius: 12,
      padding: 20,
    },
    button: {
      background: "#3457e8",
      color: "#fff",
      border: 0,
      borderRadius: 8,
      padding: "10px 16px",
      cursor: "pointer",
      fontWeight: 600,
    },
    input: {
      padding: 11,
      border: "1px solid #dce1ea",
      borderRadius: 8,
      fontSize: 14,
      background: "#fff",
    },
    muted: { color: "#778196", fontSize: 13 },
  };

  return (
    <main style={styles.page}>
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 12,
        marginBottom: 24,
      }}>
        <div>
          <h1 style={{ margin: 0 }}>SLA Monitoring</h1>
          <p style={styles.muted}>
            Monitor response deadlines, resolution deadlines and ticket compliance.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <a href="/admin" style={{ color: "#3457e8", fontSize: 14 }}>
            Admin Dashboard
          </a>
          <button style={styles.button} onClick={() => void loadData()} disabled={loading}>
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      {error && (
        <div style={{
          ...styles.card,
          color: "#b91c1c",
          marginBottom: 18,
          borderColor: "#fecaca",
        }}>
          {error}
        </div>
      )}

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))",
        gap: 16,
        marginBottom: 22,
      }}>
        {cards.map((card) => (
          <div key={card.label} style={styles.card}>
            <p style={styles.muted}>{card.label}</p>
            <h2 style={{ fontSize: 30, margin: 0 }}>{card.value}</h2>
          </div>
        ))}
      </div>

      <div style={{ ...styles.card, marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>SLA compliance details</h3>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
          gap: 18,
        }}>
          <div>
            <p style={styles.muted}>Response breaches</p>
            <strong>{metrics?.responseBreached ?? 0}</strong>
          </div>
          <div>
            <p style={styles.muted}>Resolution breaches</p>
            <strong>{metrics?.resolutionBreached ?? 0}</strong>
          </div>
          <div>
            <p style={styles.muted}>Responses met</p>
            <strong>{metrics?.responseMet ?? 0}</strong>
          </div>
          <div>
            <p style={styles.muted}>Resolutions met</p>
            <strong>{metrics?.resolutionMet ?? 0}</strong>
          </div>
        </div>
      </div>

      <div style={{ ...styles.card, overflowX: "auto" }}>
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
        }}>
          <div>
            <h3 style={{ margin: 0 }}>Ticket SLA Status</h3>
            <p style={styles.muted}>
              Last updated: {lastUpdated || "Not yet loaded"}
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              style={styles.input}
              placeholder="Search ticket, customer or agent..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              style={styles.input}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="ALL">All SLA statuses</option>
              <option value="ON TRACK">On Track</option>
              <option value="AT RISK">At Risk</option>
              <option value="BREACHED">Breached</option>
              <option value="COMPLETED">Completed</option>
              <option value="NO DEADLINE">No Deadline</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p style={styles.muted}>Loading ticket SLA data...</p>
        ) : (
          <table style={{
            width: "100%",
            minWidth: 1050,
            borderCollapse: "collapse",
            textAlign: "left",
          }}>
            <thead>
              <tr style={{ background: "#f7f8fb" }}>
                {[
                  "Ticket",
                  "Customer",
                  "Priority",
                  "Agent",
                  "First response",
                  "Response deadline",
                  "Resolution deadline",
                  "SLA status",
                ].map((heading) => (
                  <th key={heading} style={{ padding: 12, fontSize: 12 }}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredTickets.map((ticket) => (
                <tr key={ticket.id} style={{ borderTop: "1px solid #e5e9f0" }}>
                  <td style={{ padding: 12, maxWidth: 220 }}>
                    <strong>{ticket.title || "Untitled ticket"}</strong>
                    <div style={styles.muted}>{ticket.id.slice(0, 8)}</div>
                  </td>
                  <td style={{ padding: 12 }}>
                    {ticket.customer?.name || "Unknown"}
                  </td>
                  <td style={{ padding: 12 }}>{ticket.priority || "—"}</td>
                  <td style={{ padding: 12 }}>
                    {ticket.assignedAgent?.name || "Unassigned"}
                  </td>
                  <td style={{ padding: 12, fontSize: 12 }}>
                    {formatDate(ticket.firstResponseAt)}
                  </td>
                  <td style={{ padding: 12, fontSize: 12 }}>
                    {formatDate(ticket.responseDueAt)}
                  </td>
                  <td style={{ padding: 12, fontSize: 12 }}>
                    {formatDate(ticket.resolutionDueAt)}
                  </td>
                  <td style={{ padding: 12 }}>
                    <StatusBadge status={getSlaState(ticket)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {!loading && filteredTickets.length === 0 && (
          <p style={styles.muted}>
            No tickets match this filter. If no tickets appear, check whether the ticket API returns a ticket list.
          </p>
        )}
      </div>
    </main>
  );
}