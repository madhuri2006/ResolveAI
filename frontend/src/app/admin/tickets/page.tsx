"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "resolveai_admin_token";

type Ticket = {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  category: string | null;
  sentiment: string | null;
  department: string | null;
  aiSummary: string | null;
  aiStatus: string;
  customerId: string;
  assignedAgentId: string | null;
  resolvedAt: string | null;
  resolvedById: string | null;
  createdAt: string;
  customer?: { id: string; name: string; email: string };
  assignedAgent?: { id: string; name: string; email: string } | null;
};

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
};

type Message = {
  id: string;
  content: string;
  createdAt: string;
  sender?: { name: string; role?: string };
};

const colors: Record<string, string> = {
  OPEN: "#2563eb",
  IN_PROGRESS: "#d97706",
  RESOLVED: "#16a34a",
  CLOSED: "#64748b",
  HIGH: "#dc2626",
  CRITICAL: "#991b1b",
  MEDIUM: "#d97706",
  LOW: "#16a34a",
};

export default function AdminTicketsPage() {
  const [token, setToken] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [agents, setAgents] = useState<User[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [priority, setPriority] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [agentId, setAgentId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const request = useCallback(async (
    path: string,
    options: RequestInit = {},
    auth = token
  ) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
        ...options.headers,
      },
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.message || "Request failed.");
    }
    return result;
  }, [token]);

  const loadTickets = useCallback(async () => {
    const result = await request("/tickets");
    setTickets(result.data.tickets || []);
  }, [request]);

  const loadAgents = useCallback(async () => {
    const result = await request("/admin/users?role=AGENT");
    setAgents((result.data.users || []).filter((u: User) => u.isActive));
  }, [request]);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadTickets(), loadAgents()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load tickets.");
    } finally {
      setLoading(false);
    }
  }, [token, loadTickets, loadAgents]);

  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (!saved) {
      setError("Admin login required. Please sign in from the Admin Portal.");
      return;
    }
    setToken(saved);
  }, []);

  useEffect(() => {
    if (token) refresh();
  }, [token, refresh]);

  async function openTicket(ticket: Ticket) {
    setSelected(ticket);
    setAgentId(ticket.assignedAgentId || "");
    setMessages([]);
    setError("");
    try {
      const result = await request(`/tickets/${ticket.id}/messages`);
      setMessages(result.data.messages || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load conversation.");
    }
  }

  async function assignAgent() {
    if (!selected || !agentId) {
      setError("Select an active agent first.");
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const ticketId = selected.id;
      const agent = agents.find(a => a.id === agentId);

      if (!agent) {
        throw new Error("Selected agent could not be found.");
      }

      await request(`/admin/tickets/${ticketId}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ agentId }),
      });

      const updatedAssignment = {
        assignedAgentId: agent.id,
        assignedAgent: {
          id: agent.id,
          name: agent.name,
          email: agent.email,
        },
      };

      setTickets(previous =>
        previous.map(ticket =>
          ticket.id === ticketId
            ? { ...ticket, ...updatedAssignment }
            : ticket
        )
      );

      setSelected(previous =>
        previous && previous.id === ticketId
          ? { ...previous, ...updatedAssignment }
          : previous
      );

      setNotice("Ticket assigned successfully.");

      await loadTickets();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Assignment failed.");
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(nextStatus: string) {
    if (!selected) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await request(`/tickets/${selected.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice("Ticket status updated successfully.");
      await loadTickets();
      setSelected({ ...selected, status: nextStatus });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Status update failed.");
    } finally {
      setLoading(false);
    }
  }

  const filtered = tickets.filter(ticket => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      ticket.title.toLowerCase().includes(q) ||
      ticket.description.toLowerCase().includes(q) ||
      (ticket.customer?.name || "").toLowerCase().includes(q) ||
      ticket.id.toLowerCase().includes(q);

    return matchesSearch &&
      (status === "ALL" || ticket.status === status) &&
      (priority === "ALL" || ticket.priority === priority) &&
      (category === "ALL" || ticket.category === category);
  });

  const categories = Array.from(
    new Set(tickets.map(t => t.category).filter(Boolean))
  ) as string[];

  if (!token && !error) {
    return <main style={styles.center}>Loading Admin Ticket Management...</main>;
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <a href="/admin" style={styles.back}>← Back to Admin Portal</a>
          <h1 style={styles.heading}>Ticket Management</h1>
          <p style={styles.muted}>Manage, assign and track customer support tickets.</p>
        </div>
        <button style={styles.primary} onClick={refresh} disabled={loading}>
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </header>

      {error && <div style={styles.error}>{error}</div>}
      {notice && <div style={styles.success}>{notice}</div>}

      <section style={styles.stats}>
        {[
          ["Total", tickets.length],
          ["Open", tickets.filter(t => t.status === "OPEN").length],
          ["In Progress", tickets.filter(t => t.status === "IN_PROGRESS").length],
          ["Resolved", tickets.filter(t => t.status === "RESOLVED").length],
        ].map(([label, value]) => (
          <div style={styles.stat} key={String(label)}>
            <span style={styles.muted}>{label}</span>
            <strong style={styles.statValue}>{value}</strong>
          </div>
        ))}
      </section>

      <section style={styles.panel}>
        <h2 style={styles.subheading}>All tickets</h2>
        <div style={styles.filters}>
          <input
            style={styles.input}
            placeholder="Search title, description, customer or ticket ID..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select style={styles.select} value={status} onChange={e => setStatus(e.target.value)}>
            <option value="ALL">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
          <select style={styles.select} value={priority} onChange={e => setPriority(e.target.value)}>
            <option value="ALL">All priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select style={styles.select} value={category} onChange={e => setCategory(e.target.value)}>
            <option value="ALL">All categories</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Ticket</th>
                <th style={styles.th}>Customer</th>
                <th style={styles.th}>Category</th>
                <th style={styles.th}>Priority</th>
                <th style={styles.th}>Status</th>
                <th style={styles.th}>Assigned agent</th>
                <th style={styles.th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(ticket => (
                <tr key={ticket.id}>
                  <td style={styles.td}>
                    <strong>{ticket.title}</strong>
                    <div style={styles.small}>{ticket.id.slice(0, 8)}</div>
                  </td>
                  <td style={styles.td}>
                    {ticket.customer?.name || "Customer"}
                    <div style={styles.small}>{ticket.customer?.email || ""}</div>
                  </td>
                  <td style={styles.td}>{ticket.category || "Uncategorized"}</td>
                  <td style={styles.td}>
                    <span style={{ ...styles.pill, color: colors[ticket.priority] || "#475569" }}>
                      {ticket.priority}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <span style={{ ...styles.pill, color: colors[ticket.status] || "#475569" }}>
                      {ticket.status.replace("_", " ")}
                    </span>
                  </td>
                  <td style={styles.td}>{ticket.assignedAgent?.name || "Unassigned"}</td>
                  <td style={styles.td}>
                    <button style={styles.secondary} onClick={() => openTicket(ticket)}>
                      View details
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td style={styles.td} colSpan={7}>No tickets match these filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p style={styles.muted}>Showing {filtered.length} of {tickets.length} tickets.</p>
      </section>

      {selected && (
        <div style={styles.overlay} onClick={() => setSelected(null)}>
          <section style={styles.modal} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.subheading}>{selected.title}</h2>
                <span style={styles.small}>Ticket ID: {selected.id}</span>
              </div>
              <button style={styles.close} onClick={() => setSelected(null)}>×</button>
            </div>

            <div style={styles.detailGrid}>
              <div>
                <h3 style={styles.label}>Customer</h3>
                <p>{selected.customer?.name || "Customer"}</p>
                <p style={styles.muted}>{selected.customer?.email || ""}</p>
              </div>
              <div>
                <h3 style={styles.label}>Priority / Category</h3>
                <p>{selected.priority} · {selected.category || "Uncategorized"}</p>
              </div>
              <div>
                <h3 style={styles.label}>Department</h3>
                <p>{selected.department || "Not classified"}</p>
              </div>
              <div>
                <h3 style={styles.label}>Sentiment</h3>
                <p>{selected.sentiment || "Not analyzed"}</p>
              </div>
            </div>

            <div style={styles.block}>
              <h3 style={styles.label}>Description</h3>
              <p style={styles.description}>{selected.description}</p>
            </div>

            <div style={styles.block}>
              <h3 style={styles.label}>AI Summary</h3>
              <p style={styles.description}>{selected.aiSummary || "No AI summary available."}</p>
              <span style={styles.small}>AI processing: {selected.aiStatus}</span>
            </div>

            <div style={styles.block}>
              <h3 style={styles.label}>Assignment</h3>
              <p style={styles.muted}>
                Currently assigned to: {selected.assignedAgent?.name || "No agent assigned"}
              </p>
              <div style={styles.actionRow}>
                <select style={styles.select} value={agentId} onChange={e => setAgentId(e.target.value)}>
                  <option value="">Select an active agent</option>
                  {agents.map(agent => (
                    <option key={agent.id} value={agent.id}>{agent.name} ({agent.email})</option>
                  ))}
                </select>
                <button style={styles.primary} onClick={assignAgent} disabled={loading || !agentId}>
                  Assign / Reassign
                </button>
              </div>
            </div>

            <div style={styles.block}>
              <h3 style={styles.label}>Update status</h3>
              <div style={styles.actionRow}>
                <select
                  style={styles.select}
                  value={selected.status}
                  onChange={e => updateStatus(e.target.value)}
                  disabled={loading}
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </select>
              </div>
              {selected.resolvedAt && (
                <p style={styles.small}>
                  Resolved: {new Date(selected.resolvedAt).toLocaleString()}
                </p>
              )}
            </div>

            <div style={styles.block}>
              <h3 style={styles.label}>Customer conversation</h3>
              {messages.length === 0 ? (
                <p style={styles.muted}>No messages available for this ticket.</p>
              ) : messages.map(message => (
                <div style={styles.message} key={message.id}>
                  <strong>{message.sender?.name || "User"}</strong>
                  <p>{message.content}</p>
                  <span style={styles.small}>
                    {new Date(message.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", background: "#f8fafc", color: "#0f172a", padding: "32px", fontFamily: "Arial, sans-serif" },
  center: { padding: 60, textAlign: "center" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, marginBottom: 26, flexWrap: "wrap" },
  back: { color: "#2563eb", textDecoration: "none", fontSize: 13 },
  heading: { fontSize: 29, margin: "12px 0 5px", fontWeight: 750 },
  subheading: { fontSize: 19, margin: "0 0 16px", fontWeight: 700 },
  muted: { color: "#64748b", fontSize: 13 },
  small: { color: "#64748b", fontSize: 11, display: "block", marginTop: 4 },
  primary: { border: 0, borderRadius: 8, background: "#2563eb", color: "white", padding: "11px 16px", cursor: "pointer", fontWeight: 600 },
  secondary: { border: "1px solid #cbd5e1", borderRadius: 7, background: "white", padding: "8px 11px", cursor: "pointer" },
  close: { border: 0, background: "transparent", fontSize: 27, cursor: "pointer" },
  stats: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 14, marginBottom: 22 },
  stat: { background: "white", padding: 18, border: "1px solid #e2e8f0", borderRadius: 11 },
  statValue: { display: "block", fontSize: 28, marginTop: 8 },
  panel: { background: "white", padding: 22, border: "1px solid #e2e8f0", borderRadius: 12 },
  filters: { display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 18 },
  input: { flex: "1 1 240px", minWidth: 200, padding: 11, border: "1px solid #cbd5e1", borderRadius: 8 },
  select: { minWidth: 145, padding: 10, border: "1px solid #cbd5e1", borderRadius: 8, background: "white" },
  tableWrap: { overflowX: "auto" },
  table: { width: "100%", borderCollapse: "collapse", textAlign: "left" },
  th: { padding: "13px 10px", borderBottom: "1px solid #e2e8f0", color: "#64748b", fontSize: 12, whiteSpace: "nowrap" },
  td: { padding: "14px 10px", borderBottom: "1px solid #f1f5f9", fontSize: 13, verticalAlign: "middle" },
  pill: { fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" },
  error: { background: "#fef2f2", color: "#b91c1c", padding: 12, borderRadius: 8, marginBottom: 15 },
  success: { background: "#f0fdf4", color: "#15803d", padding: 12, borderRadius: 8, marginBottom: 15 },
  overlay: { position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", zIndex: 50, display: "flex", justifyContent: "flex-end" },
  modal: { background: "white", width: "min(650px,100%)", height: "100%", overflowY: "auto", padding: 25, boxShadow: "-10px 0 30px #0002" },
  modalHeader: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #e2e8f0", paddingBottom: 16 },
  detailGrid: { display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 18, padding: "18px 0" },
  label: { fontSize: 13, fontWeight: 700, color: "#475569", marginBottom: 8 },
  block: { borderTop: "1px solid #e2e8f0", padding: "18px 0" },
  description: { fontSize: 14, lineHeight: 1.65, whiteSpace: "pre-wrap" },
  actionRow: { display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" },
  message: { background: "#f8fafc", padding: 12, borderRadius: 9, marginBottom: 10, fontSize: 13 },
};
