"use client";

import { useCallback, useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
};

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
  createdAt: string;
  customer: { id: string; name: string; email: string };
  assignedAgent?: { id: string; name: string; email: string } | null;
};

type Message = {
  id: string;
  content: string;
  senderId: string;
  createdAt: string;
  sender: {
    id: string;
    name: string;
    role: string;
  };
};

type Stats = {
  total: number;
  byStatus: {
    open: number;
    inProgress: number;
    resolved: number;
    closed: number;
  };
  byPriority: { high: number; critical: number };
};

export default function Home() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("agent@resolveai.com");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [aiReply, setAiReply] = useState("");
  const [replyTone, setReplyTone] = useState("Empathetic");
  const [replyLoading, setReplyLoading] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [replyCopied, setReplyCopied] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageSending, setMessageSending] = useState(false);
  const [messageError, setMessageError] = useState("");

  const apiRequest = useCallback(async (path: string, options: RequestInit = {}, authToken = token) => {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...options.headers,
      },
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Something went wrong.");
    }

    return result;
  }, [token]);

  const loadDashboard = useCallback(async (activeToken: string) => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (priority) params.set("priority", priority);
      if (assignedToMe) params.set("assignedToMe", "true");
      params.set("page", String(pagination.page));
      params.set("limit", "10");

      const query = params.toString();
      const [ticketResult, statsResult, userResult] = await Promise.all([
        apiRequest(`/tickets/agent${query ? `?${query}` : ""}`, {}, activeToken),
        apiRequest("/tickets/agent/stats", {}, activeToken),
        apiRequest("/auth/me", {}, activeToken),
      ]);

      if (userResult.data.user.role !== "AGENT" && userResult.data.user.role !== "ADMIN") {
        throw new Error("This dashboard is available to support agents and admins only.");
      }

      setTickets(ticketResult.data.tickets || []);
      setPagination(ticketResult.data.pagination || {
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
      });
      setStats(statsResult.data.stats);
      setUser(userResult.data.user);
      setToken(activeToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard.");
      sessionStorage.removeItem("resolveai_token");
      setToken("");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [apiRequest, search, status, priority, assignedToMe, pagination.page]);

  useEffect(() => {
    if (selectedTicket && token) {
      setMessages([]);
      setMessageDraft("");
      loadMessages(selectedTicket.id);
    } else {
      setMessages([]);
    }
  }, [selectedTicket?.id, token]);
  useEffect(() => {
    const savedToken = sessionStorage.getItem("resolveai_token");
    if (savedToken) {
      loadDashboard(savedToken);
    }
  }, [loadDashboard]);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginLoading(true);
    setError("");

    try {
      const result = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }, "");

      const newToken = result.data.token;
      if (!newToken) throw new Error("Login response did not contain a token.");

      sessionStorage.setItem("resolveai_token", newToken);
      setPassword("");
      await loadDashboard(newToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoginLoading(false);
    }
  }

  async function updateStatus(ticketId: string, newStatus: string) {
    setNotice("");
    try {
      await apiRequest(`/tickets/${ticketId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      setNotice("Ticket status updated successfully.");
      await loadDashboard(token);
      setSelectedTicket(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update ticket.");
    }
  }

  async function generateAiReply() {
    if (!selectedTicket) return;

    setReplyLoading(true);
    setReplyError("");
    setAiReply("");
    setReplyCopied(false);

    try {
      const result = await apiRequest(
        `/tickets/${selectedTicket.id}/ai-reply`,
        {
          method: "POST",
          body: JSON.stringify({ tone: replyTone }),
        }
      );

      setAiReply(result.data.reply);
    } catch (err) {
      setReplyError(
        err instanceof Error ? err.message : "Could not generate reply."
      );
    } finally {
      setReplyLoading(false);
    }
  }

  async function copyAiReply() {
    try {
      await navigator.clipboard.writeText(aiReply);
      setReplyCopied(true);
    } catch {
      setReplyError("Could not copy the reply. Please copy it manually.");
    }
  }

  async function loadMessages(ticketId: string) {
    setMessagesLoading(true);
    setMessageError("");

    try {
      const result = await apiRequest(`/tickets/${ticketId}/messages`);
      setMessages(result.data.messages || []);
    } catch (err) {
      setMessageError(
        err instanceof Error ? err.message : "Could not load conversation."
      );
    } finally {
      setMessagesLoading(false);
    }
  }

  async function sendMessage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedTicket || !messageDraft.trim() || messageSending) return;

    setMessageSending(true);
    setMessageError("");

    try {
      await apiRequest(`/tickets/${selectedTicket.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: messageDraft.trim() }),
      });

      setMessageDraft("");
      await loadMessages(selectedTicket.id);
    } catch (err) {
      setMessageError(
        err instanceof Error ? err.message : "Could not send message."
      );
    } finally {
      setMessageSending(false);
    }
  }
  function logout() {
    sessionStorage.removeItem("resolveai_token");
    setToken("");
    setUser(null);
    setTickets([]);
    setStats(null);
    setSelectedTicket(null);
    setError("");
  }

  function badgeClass(value: string) {
    const normalized = value.toUpperCase();
    if (normalized === "CRITICAL" || normalized === "HIGH" || normalized === "NEGATIVE") return "badge-red";
    if (normalized === "RESOLVED" || normalized === "CLOSED" || normalized === "POSITIVE" || normalized === "COMPLETED") return "badge-green";
    if (normalized === "IN_PROGRESS" || normalized === "MEDIUM" || normalized === "NEUTRAL") return "badge-amber";
    return "badge-blue";
  }

  if (!token || !user) {
    return (
      <main className="login-shell">
        <div className="login-card">
          <div className="brand-mark">R</div>
          <div className="brand-name">Resolve<span>AI</span></div>
          <p className="login-subtitle">Customer support, made intelligent.</p>

          <div className="login-heading">
            <h1>Welcome back</h1>
            <p>Sign in to your support workspace.</p>
          </div>

          <form onSubmit={handleLogin} className="login-form">
            <label>Email address</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="agent@example.com" />

            <label>Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Enter your password" />

            {error && <div className="error-message">{error}</div>}

            <button className="primary-button" disabled={loginLoading}>
              {loginLoading ? "Signing in..." : "Sign in to dashboard"}
            </button>
          </form>

          <p className="login-footer">Secure workspace · Powered by ResolveAI</p>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark small-mark">R</div>
          <span>Resolve<span className="brand-accent">AI</span></span>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <div className="nav-item active"><span>▦</span> Overview</div>
        <div className="nav-item"><span>▤</span> All tickets</div>
        <div className="nav-item"><span>◷</span> Pending tickets</div>
        <div className="nav-item"><span>✓</span> Resolved</div>

        <div className="sidebar-bottom">
          <div className="workspace-label">ACCOUNT</div>
          <div className="profile">
            <div className="avatar">{user.name.charAt(0).toUpperCase()}</div>
            <div className="profile-info">
              <strong>{user.name}</strong>
              <span>{user.role}</span>
            </div>
          </div>
          <button className="logout-button" onClick={logout}>↪ Sign out</button>
        </div>
      </aside>

      <section className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">Workspace / Overview</div>
            <h2>Support Dashboard</h2>
          </div>
          <div className="topbar-right">
            <span className="live-indicator">● Live workspace</span>
            <div className="avatar">{user.name.charAt(0).toUpperCase()}</div>
          </div>
        </header>

        <div className="dashboard-content">
          <div className="welcome-row">
            <div>
              <h1>Good to see you, {user.name.split(" ")[0]}! 👋</h1>
              <p>Here&apos;s what&apos;s happening with your support tickets today.</p>
            </div>
            <button className="refresh-button" onClick={() => loadDashboard(token)}>↻ Refresh data</button>
          </div>

          {error && <div className="error-message">{error}</div>}
          {notice && <div className="success-message">{notice}</div>}

          <div className="stats-grid">
            <StatCard label="Total tickets" value={stats?.total ?? "—"} icon="▤" color="blue" />
            <StatCard label="Open tickets" value={stats?.byStatus.open ?? "—"} icon="◷" color="amber" />
            <StatCard label="In progress" value={stats?.byStatus.inProgress ?? "—"} icon="◉" color="purple" />
            <StatCard label="Resolved" value={stats?.byStatus.resolved ?? "—"} icon="✓" color="green" />
            <StatCard label="High priority" value={stats?.byPriority.high ?? "—"} icon="↑" color="red" />
          </div>

          <div className="section-heading">
            <div>
              <h2>Ticket management</h2>
              <p>Review customer issues and AI-generated insights.</p>
            </div>
            <span className="ticket-count">{tickets.length} tickets shown</span>
          </div>

          <div className="filter-bar">
            <div className="search-box">
              <span>⌕</span>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tickets..." />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
            </select>
            <select value={priority} onChange={(e) => {
              setPagination(current => ({ ...current, page: 1 }));
              setPriority(e.target.value);
            }}>
              <option value="">All priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
            <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={assignedToMe}
                onChange={(e) => {
                  setPagination(current => ({ ...current, page: 1 }));
                  setAssignedToMe(e.target.checked);
                }}
              />
              My assigned tickets
            </label>
          </div>

          <div className="ticket-table-wrap">
            <div className="table-scroll">
              <table className="ticket-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Customer</th>
                    <th>Assigned agent</th>
                    <th>Category</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>AI analysis</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} className="empty-state">Loading tickets...</td></tr>
                  ) : tickets.length === 0 ? (
                    <tr><td colSpan={8} className="empty-state">No tickets match your filters.</td></tr>
                  ) : tickets.map((ticket) => (
                    <tr key={ticket.id}>
                      <td>
                        <button className="ticket-title" onClick={() => {
                          setSelectedTicket(ticket);
                          setAiReply("");
                          setReplyError("");
                          setReplyCopied(false);
                        }}>{ticket.title}</button>
                        <span className="ticket-id">#{ticket.id.slice(0, 8)}</span>
                      </td>
                      <td>
                        <strong className="customer-name">{ticket.customer.name}</strong>
                        <span className="customer-email">{ticket.customer.email}</span>
                      </td>
                      <td>{ticket.assignedAgent?.name || "Unassigned"}</td>
                      <td>{ticket.category ?? "Unclassified"}</td>
                      <td><span className={`status-badge ${badgeClass(ticket.priority)}`}>{ticket.priority}</span></td>
                      <td><span className={`status-badge ${badgeClass(ticket.status)}`}>{ticket.status.replace("_", " ")}</span></td>
                      <td>
                        <span className={`status-badge ${badgeClass(ticket.aiStatus)}`}>{ticket.aiStatus}</span>
                        {ticket.sentiment && <span className="sentiment-label">{ticket.sentiment}</span>}
                      </td>
                      <td><button className="view-button" onClick={() => {
                          setSelectedTicket(ticket);
                          setAiReply("");
                          setReplyError("");
                          setReplyCopied(false);
                        }}>View →</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            marginTop: 18,
            flexWrap: "wrap",
          }}>
            <p className="table-note">
              Showing {tickets.length} of {pagination.total} tickets.
              Page {pagination.page} of {Math.max(1, pagination.totalPages)}.
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="secondary-button"
                disabled={loading || pagination.page <= 1}
                onClick={() => setPagination(current => ({
                  ...current,
                  page: Math.max(1, current.page - 1),
                }))}
              >
                Previous
              </button>
              <button
                className="secondary-button"
                disabled={loading || pagination.page >= pagination.totalPages}
                onClick={() => setPagination(current => ({
                  ...current,
                  page: Math.min(current.totalPages, current.page + 1),
                }))}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </section>

      {selectedTicket && (
        <div className="modal-backdrop" onClick={() => setSelectedTicket(null)}>
          <div className="ticket-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="modal-kicker">TICKET DETAILS · #{selectedTicket.id.slice(0, 8)}</span>
                <h2>{selectedTicket.title}</h2>
              </div>
              <button className="close-button" onClick={() => setSelectedTicket(null)}>✕</button>
            </div>

            <div className="modal-section">
              <label>CUSTOMER</label>
              <strong>{selectedTicket.customer.name}</strong>
              <span>{selectedTicket.customer.email}</span>
            </div>

            <div className="modal-section">
              <label>DESCRIPTION</label>
              <p>{selectedTicket.description}</p>
            </div>

            <div className="insight-card">
              <div className="insight-heading">✦ AI-generated insights</div>
              <div className="insight-grid">
                <div><label>CATEGORY</label><strong>{selectedTicket.category ?? "Pending"}</strong></div>
                <div><label>PRIORITY</label><strong>{selectedTicket.priority}</strong></div>
                <div><label>SENTIMENT</label><strong>{selectedTicket.sentiment ?? "Pending"}</strong></div>
                <div><label>DEPARTMENT</label><strong>{selectedTicket.department ?? "Pending"}</strong></div>
              </div>
              <label>AI SUMMARY</label>
              <p>{selectedTicket.aiSummary ?? "AI analysis is not available for this ticket yet."}</p>
            </div>

            <div className="ai-reply-section">
              <div className="ai-reply-title">
                <div>
                  <strong>✦ AI Reply Assistant</strong>
                  <p>Generate a suggested response for this customer.</p>
                </div>
                <span className="ai-label">GEMINI AI</span>
              </div>

              <label className="tone-label">REPLY TONE</label>
              <select
                className="tone-select"
                value={replyTone}
                onChange={(e) => setReplyTone(e.target.value)}
              >
                <option value="Empathetic">Empathetic</option>
                <option value="Professional">Professional</option>
                <option value="Concise">Concise</option>
              </select>

              <button
                className="primary-button generate-button"
                onClick={generateAiReply}
                disabled={replyLoading}
              >
                {replyLoading ? "Generating reply..." : "✦ Generate AI Reply"}
              </button>

              {replyError && (
                <div className="error-message">{replyError}</div>
              )}

              {aiReply && (
                <div className="generated-reply">
                  <div className="reply-heading">
                    <strong>Suggested customer reply</strong>
                    <span>Editable draft</span>
                  </div>

                  <textarea
                    value={aiReply}
                    onChange={(e) => setAiReply(e.target.value)}
                    rows={8}
                    aria-label="Edit AI-generated customer reply"
                  />

                  <button
                    className="secondary-button copy-reply-button"
                    onClick={copyAiReply}
                  >
                    {replyCopied ? "✓ Copied" : "Copy reply"}
                  </button>

                  <p className="reply-disclaimer">
                    Review and edit this draft before sharing it with the customer.
                    It has not been sent.
                  </p>
                </div>
              )}
            </div>

            <div className="modal-section conversation-section">
              <div className="conversation-heading">
                <div>
                  <h3>Ticket Conversation</h3>
                  <p>Communicate directly with the customer.</p>
                </div>
                <span className="conversation-count">{messages.length} messages</span>
              </div>

              <div className="conversation-list">
                {messagesLoading ? (
                  <div className="conversation-empty">Loading conversation...</div>
                ) : messages.length === 0 ? (
                  <div className="conversation-empty">
                    No messages yet. Start the conversation below.
                  </div>
                ) : (
                  messages.map((message) => {
                    const isAgent = message.sender.role !== "CUSTOMER";

                    return (
                      <div
                        key={message.id}
                        className={`message-row ${isAgent ? "agent-message" : "customer-message"}`}
                      >
                        <div className="message-meta">
                          <strong>{message.sender.name}</strong>
                          <span>{isAgent ? "Agent" : "Customer"}</span>
                        </div>
                        <div className="message-bubble">{message.content}</div>
                        <time className="message-time">
                          {new Date(message.createdAt).toLocaleString()}
                        </time>
                      </div>
                    );
                  })
                )}
              </div>

              {messageError && (
                <div className="error-message">{messageError}</div>
              )}

              <form className="message-composer" onSubmit={sendMessage}>
                <textarea
                  value={messageDraft}
                  onChange={(e) => setMessageDraft(e.target.value)}
                  placeholder="Write a message to the customer..."
                  rows={3}
                  maxLength={5000}
                  aria-label="Write a customer message"
                />

                {aiReply && (
                  <button
                    type="button"
                    className="use-ai-draft"
                    onClick={() => {
                      setMessageDraft(aiReply);
                      setMessageError("");
                    }}
                  >
                    Use AI-generated draft
                  </button>
                )}

                <div className="composer-footer">
                  <span>{messageDraft.length}/5000</span>
                  <button
                    type="submit"
                    className="primary-button send-message-button"
                    disabled={!messageDraft.trim() || messageSending}
                  >
                    {messageSending ? "Sending..." : "Send message →"}
                  </button>
                </div>
              </form>
            </div>
            <div className="modal-section">
              <label>UPDATE TICKET STATUS</label>
              <select
                value={selectedTicket.status}
                onChange={(e) => updateStatus(selectedTicket.id, e.target.value)}
              >
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>

            <button className="secondary-button" onClick={() => setSelectedTicket(null)}>Close details</button>
          </div>
        </div>
      )}
    </main>
  );
}

function StatCard({ label, value, icon, color }: {
  label: string;
  value: string | number;
  icon: string;
  color: string;
}) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}>{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

