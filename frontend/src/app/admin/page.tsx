"use client";

import { useEffect, useState, type FormEvent } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "resolveai_admin_token";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: string;
};

type Dashboard = {
  organization: { id: string; name: string } | null;
  users: { total: number; customers: number; agents: number; active: number };
  tickets: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    closed: number;
  };
};

type AgentWorkload = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  assignedTickets: number;
  openTickets: number;
  inProgressTickets: number;
  pendingTickets: number;
  resolvedAssignedTickets: number;
  closedAssignedTickets: number;
  resolvedByAgent: number;
  resolutionRate: number;
};

type Analytics = {
  totalTickets: number;
  status: Record<string, number>;
  priority: Record<string, number>;
  categories: Record<string, number>;
  last30Days: { date: string; count: number }[];
  averageResolutionHours: number | null;
  resolvedTicketsWithRecordedTime: number;
  agentPerformance: {
    agentId: string;
    agentName: string;
    assigned: number;
    resolved: number;
  }[];
};
type SlaPolicy = {
  id: string;
  organizationId: string;
  priority: string;
  responseMinutes: number;
  resolutionMinutes: number;
};

type SlaMetrics = {
  totalTickets: number;
  onTrack: number;
  atRisk: number;
  breached: number;
  responseBreached: number;
  resolutionBreached: number;
  responseMet: number;
  resolutionMet: number;
};

export default function AdminDashboard() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("admin@resolveai.com");
  const [password, setPassword] = useState("");
  const [adminName, setAdminName] = useState("");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicy[]>([]);
  const [slaMetrics, setSlaMetrics] = useState<SlaMetrics | null>(null);
  const [savingSla, setSavingSla] = useState(false);
  const [agentWorkload, setAgentWorkload] = useState<AgentWorkload[]>([]);
  const [workloadSummary, setWorkloadSummary] = useState({
    totalAgents: 0,
    activeAgents: 0,
    inactiveAgents: 0,
    totalPending: 0,
    totalAssigned: 0,
  });
  const [section, setSection] = useState("Overview");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [agentName, setAgentName] = useState("");
  const [agentEmail, setAgentEmail] = useState("");
  const [agentPassword, setAgentPassword] = useState("");
  const [showAgentForm, setShowAgentForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function request(path: string, options: RequestInit = {}, auth = token) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
        ...options.headers,
      },
    });

    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Request failed.");
    return result;
  }

  async function loadDashboard(auth = token) {
    const result = await request("/admin/dashboard", {}, auth);
    setDashboard(result.data);
  }

  async function loadUsers(auth = token) {
    const result = await request("/admin/users", {}, auth);
    setUsers(result.data.users || []);
  }

  async function loadAnalytics(auth = token) {
    const result = await request("/admin/analytics", {}, auth);
    setAnalytics(result.data);
  }

  async function loadAgentWorkload(auth = token) {
    const result = await request("/admin/agents/workload", {}, auth);
    setAgentWorkload(result.data.agents || []);
    setWorkloadSummary(result.data.summary || {
      totalAgents: 0,
      activeAgents: 0,
      inactiveAgents: 0,
      totalPending: 0,
      totalAssigned: 0,
    });
  }
  async function loadSla(auth = token) {
    const [policiesResult, metricsResult] = await Promise.all([
      request("/admin/sla/policies", {}, auth),
      request("/admin/sla/metrics", {}, auth),
    ]);

    const receivedPolicies = policiesResult?.data?.policies;

    if (!Array.isArray(receivedPolicies)) {
      throw new Error("SLA policies were not returned in the expected format.");
    }

    const normalizedPolicies: SlaPolicy[] = receivedPolicies.map((policy: SlaPolicy) => ({
      ...policy,
      responseMinutes: Number(policy.responseMinutes),
      resolutionMinutes: Number(policy.resolutionMinutes),
    }));

    setSlaPolicies(normalizedPolicies);
    setSlaMetrics(metricsResult.data);
  }

  async function refreshSla() {
    setError("");
    setNotice("");

    try {
      await loadSla();
      setNotice("SLA policies and metrics refreshed successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to refresh SLA data.");
    }
  }

  async function saveSlaPolicies() {
    setSavingSla(true);
    setError("");
    setNotice("");

    try {
      const policies = slaPolicies.map((policy) => ({
        priority: policy.priority,
        responseMinutes: Number(policy.responseMinutes),
        resolutionMinutes: Number(policy.resolutionMinutes),
      }));

      if (policies.some((policy) =>
        !Number.isInteger(policy.responseMinutes) ||
        !Number.isInteger(policy.resolutionMinutes) ||
        policy.responseMinutes <= 0 ||
        policy.resolutionMinutes <= 0
      )) {
        throw new Error("All SLA times must be positive whole numbers of minutes.");
      }

      await request("/admin/sla/policies", {
        method: "PUT",
        body: JSON.stringify({ policies }),
      });

      await loadSla();
      setNotice("SLA policies saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save SLA policies.");
    } finally {
      setSavingSla(false);
    }
  }

  async function loadAll(auth = token) {
    await Promise.all([
      loadDashboard(auth),
      loadUsers(auth),
      loadAnalytics(auth),
      loadAgentWorkload(auth),
      loadSla(auth),
    ]);
  }

  async function refreshAll() {
    if (!token || refreshing) return;

    setRefreshing(true);
    setError("");
    setNotice("");

    try {
      await loadAll(token);
      setNotice("Dashboard, users and analytics refreshed successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to refresh dashboard data."
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const result = await request("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }, "");

      const auth = result.data.token;
      const me = await request("/auth/me", {}, auth);

      if (me.data.user.role !== "ADMIN") {
        throw new Error("This portal is only for administrators.");
      }

      localStorage.setItem(TOKEN_KEY, auth);
      setToken(auth);
      setAdminName(me.data.user.name);
      setPassword("");
      await loadAll(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (!saved) return;

    request("/auth/me", {}, saved)
      .then(async (result) => {
        if (result.data.user.role !== "ADMIN") {
          throw new Error("Not an administrator account.");
        }

        setToken(saved);
        setAdminName(result.data.user.name);
        await loadAll(saved);
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
      });
  }, []);

  async function createAgent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      await request("/admin/agents", {
        method: "POST",
        body: JSON.stringify({
          name: agentName,
          email: agentEmail,
          password: agentPassword,
        }),
      });

      setAgentName("");
      setAgentEmail("");
      setAgentPassword("");
      setShowAgentForm(false);
      setNotice("Agent account created successfully.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create agent.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleUser(user: User) {
    setError("");
    setNotice("");

    try {
      await request(`/admin/users/${user.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !user.isActive }),
      });

      setNotice(`${user.name}'s account updated.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update account.");
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setAdminName("");
    setDashboard(null);
    setUsers([]);
    setAnalytics(null);
    setSlaPolicies([]);
    setSlaMetrics(null);
    setAgentWorkload([]);
    setWorkloadSummary({
      totalAgents: 0,
      activeAgents: 0,
      inactiveAgents: 0,
      totalPending: 0,
      totalAssigned: 0,
    });
    setSection("Overview");
  }

  const visibleUsers = users.filter((user) => {
    const matchesRole = roleFilter === "ALL" || user.role === roleFilter;
    const matchesSearch =
      user.name.toLowerCase().includes(search.toLowerCase()) ||
      user.email.toLowerCase().includes(search.toLowerCase());

    return matchesRole && matchesSearch;
  });

  const styles: Record<string, React.CSSProperties> = {
    page: {
      minHeight: "100vh",
      background: "#f4f6fb",
      color: "#182230",
      fontFamily: "Arial, sans-serif",
    },
    sidebar: {
      width: 235,
      minHeight: "100vh",
      background: "#111c35",
      color: "#fff",
      padding: 24,
      boxSizing: "border-box",
      flexShrink: 0,
    },
    content: { padding: 30, flex: 1, minWidth: 0 },
    card: {
      background: "#fff",
      border: "1px solid #e5e9f0",
      borderRadius: 14,
      padding: 22,
      boxShadow: "0 3px 14px #17255408",
    },
    button: {
      background: "#3457e8",
      color: "#fff",
      border: 0,
      borderRadius: 8,
      padding: "11px 16px",
      cursor: "pointer",
      fontWeight: 600,
    },
    input: {
      width: "100%",
      padding: 12,
      border: "1px solid #dce1ea",
      borderRadius: 8,
      marginTop: 7,
      marginBottom: 15,
      boxSizing: "border-box",
      fontSize: 14,
    },
    muted: { color: "#778196", fontSize: 13 },
    nav: {
      width: "100%",
      textAlign: "left",
      padding: "12px 14px",
      border: 0,
      borderRadius: 8,
      cursor: "pointer",
      marginBottom: 8,
      fontSize: 14,
    },
  };

  if (!token) {
    return (
      <main style={{
        ...styles.page,
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}>
        <form onSubmit={login} style={{ ...styles.card, width: "min(420px, 100%)" }}>
          <h1 style={{ marginTop: 0 }}>
            Resolve<span style={{ color: "#3457e8" }}>AI</span>
          </h1>
          <p style={styles.muted}>Administrator portal</p>
          <h2>Admin Login</h2>
          {error && <p style={{ color: "#dc2626" }}>{error}</p>}
          <label>Email address</label>
          <input
            style={styles.input}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <label>Password</label>
          <input
            style={styles.input}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button style={styles.button} disabled={loading}>
            {loading ? "Signing in..." : "Sign in as Admin"}
          </button>
        </form>
      </main>
    );
  }

  if (!dashboard) {
    return (
      <main style={{ ...styles.page, padding: 40 }}>
        <h2>Loading Admin Dashboard...</h2>
        {error && <p style={{ color: "#dc2626" }}>{error}</p>}
        <button style={styles.button} onClick={logout}>Sign out</button>
      </main>
    );
  }

  const statCards = [
    { label: "Total Tickets", value: dashboard.tickets.total, color: "#3457e8" },
    { label: "Open Tickets", value: dashboard.tickets.open, color: "#d97706" },
    { label: "In Progress", value: dashboard.tickets.inProgress, color: "#7c3aed" },
    { label: "Resolved", value: dashboard.tickets.resolved, color: "#16a34a" },
    { label: "Customers", value: dashboard.users.customers, color: "#0891b2" },
    { label: "Support Agents", value: dashboard.users.agents, color: "#9333ea" },
  ];

  function BarList({ data }: { data: Record<string, number> }) {
    const entries = Object.entries(data);
    const max = Math.max(1, ...entries.map(([, value]) => value));

    return (
      <div>
        {entries.length === 0 && <p style={styles.muted}>No data available yet.</p>}
        {entries.map(([label, value]) => (
          <div key={label} style={{ marginBottom: 15 }}>
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 13,
              marginBottom: 6,
            }}>
              <span>{label.replaceAll("_", " ")}</span>
              <strong>{value}</strong>
            </div>
            <div style={{ height: 9, background: "#edf0f5", borderRadius: 20 }}>
              <div style={{
                height: 9,
                width: `${(value / max) * 100}%`,
                background: "#3457e8",
                borderRadius: 20,
              }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <main style={{ ...styles.page, display: "flex" }}>
      <aside style={styles.sidebar}>
        <h2 style={{ marginTop: 0 }}>
          Resolve<span style={{ color: "#8ca4ff" }}>AI</span>
        </h2>
        <p style={{ color: "#aab6d0", fontSize: 12 }}>ADMINISTRATION</p>

        {["Overview", "Users", "Agent Workload", "Analytics", "SLA Management"].map((item) => (
          <button
            key={item}
            onClick={() => setSection(item)}
            style={{
              ...styles.nav,
              background: section === item ? "#3457e8" : "transparent",
              color: "#fff",
            }}
          >
            {item === "Overview" ? "▦" : item === "Users" ? "♙" : item === "Agent Workload" ? "◉" : "▥"} {item}
          </button>
        ))}

        <div style={{ marginTop: 40, color: "#aab6d0", fontSize: 12 }}>
          Signed in as
        </div>
        <p style={{ fontSize: 13 }}>{adminName}</p>
        <button
          onClick={logout}
          style={{
            ...styles.nav,
            background: "#273653",
            color: "#fff",
            marginTop: 20,
          }}
        >
          Sign out
        </button>
      </aside>

      <section style={styles.content}>
        <header style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 25,
        }}>
          <div>
            <h1 style={{ margin: 0 }}>{section}</h1>
            <p style={styles.muted}>
              {dashboard.organization?.name || "Your organization"} · Admin Portal
            </p>
          </div>
          <button
            type="button"
            style={{
              ...styles.button,
              opacity: refreshing ? 0.7 : 1,
              cursor: refreshing ? "not-allowed" : "pointer",
            }}
            onClick={refreshAll}
            disabled={refreshing}
          >
            {refreshing ? "Refreshing..." : "Refresh data"}
          </button>
        </header>

        {error && <p style={{ color: "#dc2626" }}>{error}</p>}
        {notice && <p style={{ color: "#15803d" }}>{notice}</p>}

        {section === "Overview" && (
          <>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(165px,1fr))",
              gap: 16,
              marginBottom: 24,
            }}>
              {statCards.map((item) => (
                <div key={item.label} style={styles.card}>
                  <p style={styles.muted}>{item.label}</p>
                  <h2 style={{ fontSize: 30, color: item.color, margin: 0 }}>
                    {item.value}
                  </h2>
                </div>
              ))}
            </div>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))",
              gap: 20,
            }}>
              <div style={styles.card}>
                <h3>Organization overview</h3>
                <p style={styles.muted}>Total registered users</p>
                <h2>{dashboard.users.total}</h2>
                <p style={styles.muted}>Active accounts: {dashboard.users.active}</p>
                <p style={styles.muted}>Customers: {dashboard.users.customers}</p>
                <p style={styles.muted}>Agents: {dashboard.users.agents}</p>
              </div>

              <div style={styles.card}>
                <h3>Ticket status</h3>
                <BarList data={{
                  OPEN: dashboard.tickets.open,
                  IN_PROGRESS: dashboard.tickets.inProgress,
                  RESOLVED: dashboard.tickets.resolved,
                  CLOSED: dashboard.tickets.closed,
                }} />
              </div>
            </div>
          </>
        )}

        {section === "Users" && (
          <>
            <div style={{
              ...styles.card,
              marginBottom: 20,
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}>
              <div>
                <h2 style={{ margin: 0 }}>User management</h2>
                <p style={styles.muted}>Manage your organization's customers and agents.</p>
              </div>
              <button
                style={styles.button}
                onClick={() => setShowAgentForm(!showAgentForm)}
              >
                + Create agent
              </button>
            </div>

            {showAgentForm && (
              <form onSubmit={createAgent} style={{ ...styles.card, marginBottom: 20 }}>
                <h3>Create support agent</h3>
                <label>Full name</label>
                <input
                  style={styles.input}
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  minLength={2}
                  required
                />
                <label>Email</label>
                <input
                  style={styles.input}
                  type="email"
                  value={agentEmail}
                  onChange={(e) => setAgentEmail(e.target.value)}
                  required
                />
                <label>Temporary password (minimum 12 characters)</label>
                <input
                  style={styles.input}
                  type="password"
                  value={agentPassword}
                  onChange={(e) => setAgentPassword(e.target.value)}
                  minLength={12}
                  required
                />
                <button style={styles.button} disabled={loading}>
                  {loading ? "Creating..." : "Create agent account"}
                </button>
              </form>
            )}

            <div style={{ ...styles.card, overflowX: "auto" }}>
              <div style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: 20,
              }}>
                <input
                  style={{ ...styles.input, maxWidth: 300, margin: 0 }}
                  placeholder="Search by name or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  style={{ ...styles.input, maxWidth: 180, margin: 0 }}
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                >
                  <option value="ALL">All roles</option>
                  <option value="CUSTOMER">Customers</option>
                  <option value="AGENT">Agents</option>
                  <option value="ADMIN">Admins</option>
                </select>
              </div>

              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                <thead>
                  <tr style={{ background: "#f7f8fb" }}>
                    {["Name", "Email", "Role", "Account", "Action"].map((heading) => (
                      <th key={heading} style={{ padding: 13, fontSize: 13 }}>{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user) => (
                    <tr key={user.id} style={{ borderTop: "1px solid #e5e9f0" }}>
                      <td style={{ padding: 13 }}>{user.name}</td>
                      <td style={{ padding: 13 }}>{user.email}</td>
                      <td style={{ padding: 13 }}>{user.role}</td>
                      <td style={{
                        padding: 13,
                        color: user.isActive ? "#15803d" : "#dc2626",
                      }}>
                        {user.isActive ? "Active" : "Inactive"}
                      </td>
                      <td style={{ padding: 13 }}>
                        {user.role !== "ADMIN" && (
                          <button
                            style={{
                              ...styles.button,
                              background: user.isActive ? "#dc2626" : "#15803d",
                              padding: "8px 11px",
                            }}
                            onClick={() => toggleUser(user)}
                          >
                            {user.isActive ? "Deactivate" : "Activate"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {visibleUsers.length === 0 && (
                <p style={styles.muted}>No matching users found.</p>
              )}
            </div>
          </>
        )}

        {section === "Agent Workload" && (
          <>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(165px,1fr))",
              gap: 16,
              marginBottom: 20,
            }}>
              {[
                { label: "Total agents", value: workloadSummary.totalAgents },
                { label: "Active agents", value: workloadSummary.activeAgents },
                { label: "Inactive agents", value: workloadSummary.inactiveAgents },
                { label: "Assigned tickets", value: workloadSummary.totalAssigned },
                { label: "Pending workload", value: workloadSummary.totalPending },
              ].map((item) => (
                <div key={item.label} style={styles.card}>
                  <p style={styles.muted}>{item.label}</p>
                  <h2 style={{ fontSize: 28, margin: 0 }}>{item.value}</h2>
                </div>
              ))}
            </div>

            <div style={{ ...styles.card, overflowX: "auto" }}>
              <h2 style={{ marginTop: 0 }}>Agent workload details</h2>
              <p style={styles.muted}>
                Pending workload means open plus in-progress tickets.
                Resolution rate is resolved assigned tickets divided by all tickets assigned to that agent.
                Resolved by agent is tracked separately.
              </p>

              {agentWorkload.length === 0 ? (
                <p style={styles.muted}>No support agents found.</p>
              ) : (
                <table style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                  minWidth: 850,
                }}>
                  <thead>
                    <tr style={{ background: "#f7f8fb" }}>
                      {[
                        "Agent",
                        "Account",
                        "Assigned",
                        "Open",
                        "In progress",
                        "Pending",
                        "Resolved (assigned)",
                        "Resolved by agent",
                        "Resolution rate",
                      ].map((heading) => (
                        <th key={heading} style={{ padding: 12, fontSize: 12 }}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {agentWorkload.map((agent) => (
                      <tr key={agent.id} style={{ borderTop: "1px solid #e5e9f0" }}>
                        <td style={{ padding: 12 }}>
                          <strong>{agent.name}</strong>
                          <div style={styles.muted}>{agent.email}</div>
                        </td>
                        <td style={{
                          padding: 12,
                          color: agent.isActive ? "#15803d" : "#dc2626",
                        }}>
                          {agent.isActive ? "Active" : "Inactive"}
                        </td>
                        <td style={{ padding: 12 }}>{agent.assignedTickets}</td>
                        <td style={{ padding: 12 }}>{agent.openTickets}</td>
                        <td style={{ padding: 12 }}>{agent.inProgressTickets}</td>
                        <td style={{ padding: 12, fontWeight: 700 }}>{agent.pendingTickets}</td>
                        <td style={{ padding: 12 }}>{agent.resolvedAssignedTickets}</td>
                        <td style={{ padding: 12 }}>{agent.resolvedByAgent}</td>
                        <td style={{ padding: 12 }}>{agent.resolutionRate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
        {section === "SLA Management" && (
          <>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(165px,1fr))",
              gap: 16,
              marginBottom: 22,
            }}>
              {[
                { label: "Total tickets", value: slaMetrics?.totalTickets ?? 0 },
                { label: "On track", value: slaMetrics?.onTrack ?? 0 },
                { label: "At risk", value: slaMetrics?.atRisk ?? 0 },
                { label: "Breached", value: slaMetrics?.breached ?? 0 },
              ].map((item) => (
                <div key={item.label} style={styles.card}>
                  <p style={styles.muted}>{item.label}</p>
                  <h2 style={{ fontSize: 30, margin: 0 }}>{item.value}</h2>
                </div>
              ))}
            </div>

            <div style={{ ...styles.card, marginBottom: 20 }}>
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                marginBottom: 18,
              }}>
                <div>
                  <h2 style={{ margin: 0 }}>SLA Performance</h2>
                  <p style={styles.muted}>
                    Monitor first response and resolution performance.
                  </p>
                </div>
                <button
                  type="button"
                  style={styles.button}
                  onClick={refreshSla}
                >
                  Refresh SLA
                </button>
              </div>

              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))",
                gap: 16,
              }}>
                <div>
                  <p style={styles.muted}>Response breaches</p>
                  <h2>{slaMetrics?.responseBreached ?? 0}</h2>
                </div>
                <div>
                  <p style={styles.muted}>Resolution breaches</p>
                  <h2>{slaMetrics?.resolutionBreached ?? 0}</h2>
                </div>
                <div>
                  <p style={styles.muted}>Responses met</p>
                  <h2>{slaMetrics?.responseMet ?? 0}</h2>
                </div>
                <div>
                  <p style={styles.muted}>Resolutions met</p>
                  <h2>{slaMetrics?.resolutionMet ?? 0}</h2>
                </div>
              </div>
            </div>

            <div style={{ ...styles.card, overflowX: "auto" }}>
              <h2 style={{ marginTop: 0 }}>SLA Policy Management</h2>
              <p style={styles.muted}>
                Configure response and resolution deadlines in minutes.
              </p>

              {slaPolicies.length === 0 ? (
                <p style={styles.muted}>Loading SLA policies...</p>
              ) : (
                <table style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  textAlign: "left",
                  minWidth: 520,
                }}>
                  <thead>
                    <tr style={{ background: "#f7f8fb" }}>
                      {["Priority", "First response (minutes)", "Resolution (minutes)"].map((heading) => (
                        <th key={heading} style={{ padding: 12, fontSize: 12 }}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((priority) => {
                      const policy = slaPolicies.find(
                        (item) => item.priority === priority
                      );

                      if (!policy) return null;

                      return (
                        <tr key={priority} style={{ borderTop: "1px solid #e5e9f0" }}>
                          <td style={{ padding: 12, fontWeight: 700 }}>
                            {priority}
                          </td>
                          <td style={{ padding: 12 }}>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              style={{ ...styles.input, margin: 0, minWidth: 110 }}
                              value={policy.responseMinutes}
                              onChange={(e) => setSlaPolicies((current) =>
                                current.map((item) =>
                                  item.priority === priority
                                    ? { ...item, responseMinutes: Number(e.target.value) }
                                    : item
                                )
                              )}
                            />
                          </td>
                          <td style={{ padding: 12 }}>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              style={{ ...styles.input, margin: 0, minWidth: 110 }}
                              value={policy.resolutionMinutes}
                              onChange={(e) => setSlaPolicies((current) =>
                                current.map((item) =>
                                  item.priority === priority
                                    ? { ...item, resolutionMinutes: Number(e.target.value) }
                                    : item
                                )
                              )}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              <div style={{ marginTop: 20 }}>
                <button
                  type="button"
                  style={{
                    ...styles.button,
                    opacity: savingSla ? 0.7 : 1,
                  }}
                  onClick={saveSlaPolicies}
                  disabled={savingSla || slaPolicies.length !== 4}
                >
                  {savingSla ? "Saving..." : "Save SLA Policies"}
                </button>
              </div>
            </div>
          </>
        )}

        {section === "Analytics" && analytics && (
          <>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
              gap: 16,
              marginBottom: 20,
            }}>
              <div style={styles.card}>
                <p style={styles.muted}>Total tickets</p>
                <h2>{analytics.totalTickets}</h2>
              </div>
              <div style={styles.card}>
                <p style={styles.muted}>Average resolution time</p>
                <h2>
                  {analytics.averageResolutionHours === null
                    ? "N/A"
                    : `${analytics.averageResolutionHours} hrs`}
                </h2>
                <p style={styles.muted}>
                  Based on {analytics.resolvedTicketsWithRecordedTime} recorded resolutions
                </p>
              </div>
            </div>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))",
              gap: 20,
            }}>
              <div style={styles.card}>
                <h3>Tickets by status</h3>
                <BarList data={analytics.status} />
              </div>
              <div style={styles.card}>
                <h3>Tickets by priority</h3>
                <BarList data={analytics.priority} />
              </div>
              <div style={styles.card}>
                <h3>Ticket categories</h3>
                <BarList data={analytics.categories} />
              </div>
              <div style={styles.card}>
                <h3>Agent performance</h3>
                {analytics.agentPerformance.length === 0
                  ? <p style={styles.muted}>No agent assignment or resolution data yet.</p>
                  : analytics.agentPerformance.map((agent) => (
                    <div key={agent.agentId} style={{
                      borderBottom: "1px solid #e5e9f0",
                      padding: "12px 0",
                    }}>
                      <strong>{agent.agentName}</strong>
                      <p style={styles.muted}>
                        Assigned: {agent.assigned} · Resolved: {agent.resolved}
                      </p>
                    </div>
                  ))}
              </div>
              <div style={{ ...styles.card, gridColumn: "1 / -1" }}>
                <h3>Daily ticket creation</h3>
                {analytics.last30Days.length === 0
                  ? <p style={styles.muted}>No ticket trend data available.</p>
                  : <BarList data={Object.fromEntries(
                    analytics.last30Days.map((item) => [item.date, item.count])
                  )} />}
              </div>
            </div>
          </>
        )}

        {section === "Analytics" && !analytics && (
          <p>Loading analytics...</p>
        )}
      </section>
    </main>
  );
}