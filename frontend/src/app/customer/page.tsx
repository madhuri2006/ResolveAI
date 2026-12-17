"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "resolveai_customer_token";

type User = { id: string; name: string; email: string; role: string };
type Ticket = {
  id: string; title: string; description: string; status: string;
  priority: string; category: string | null; aiSummary: string | null;
  createdAt: string;
};
type Message = {
  id: string; content: string; createdAt: string;
  sender: { id: string; name: string; role: string };
};

export default function CustomerDashboard() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("madhuri@example.com");
  const [password, setPassword] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [draft, setDraft] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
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

  async function loadTickets(auth = token) {
    const result = await request("/tickets", {}, auth);
    setTickets(result.data.tickets);
  }

  async function loadMessages(ticketId: string, auth = token) {
    const result = await request(`/tickets/${ticketId}/messages`, {}, auth);
    setMessages(result.data.messages || []);
  }

  async function login(e: React.FormEvent<HTMLFormElement>) {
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
      if (me.data.user.role !== "CUSTOMER") {
        throw new Error("Please sign in with a customer account.");
      }
      sessionStorage.setItem(TOKEN_KEY, auth);
      setToken(auth);
      setUser(me.data.user);
      setPassword("");
      await loadTickets(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const saved = sessionStorage.getItem(TOKEN_KEY);
    if (!saved) return;
    request("/auth/me", {}, saved)
      .then(async (result) => {
        if (result.data.user.role !== "CUSTOMER") throw new Error("Not a customer account.");
        setToken(saved);
        setUser(result.data.user);
        await loadTickets(saved);
      })
      .catch(() => {
        sessionStorage.removeItem(TOKEN_KEY);
      });
  }, []);

  // Automatically refresh ticket status and conversation every 5 seconds.
  useEffect(() => {
    if (!token || !user) return;

    const selectedTicketId = selected?.id;

    const refreshCustomerData = async () => {
      try {
        const ticketResult = await request("/tickets", {}, token);
        const latestTickets: Ticket[] = ticketResult.data.tickets || [];
        setTickets(latestTickets);

        if (selectedTicketId) {
          const latestSelected = latestTickets.find(
            (ticket) => ticket.id === selectedTicketId
          );

          if (latestSelected) {
            setSelected(latestSelected);
          }

          const messageResult = await request(
            `/tickets/${selectedTicketId}/messages`,
            {},
            token
          );

          setMessages(messageResult.data.messages || []);
        }
      } catch {
        // Keep the dashboard usable if a temporary refresh fails.
      }
    };

    const intervalId = window.setInterval(() => {
      void refreshCustomerData();
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [token, user, selected?.id]);
  async function createTicket(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await request("/tickets", {
        method: "POST",
        body: JSON.stringify({ title, description }),
      });
      setTitle("");
      setDescription("");
      setShowCreate(false);
      setNotice("Your support ticket has been submitted.");
      await loadTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create ticket.");
    } finally {
      setLoading(false);
    }
  }

  async function openTicket(ticket: Ticket) {
    setSelected(ticket);
    setMessages([]);
    setError("");
    try {
      await loadMessages(ticket.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load conversation.");
    }
  }

  async function sendMessage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || !draft.trim()) return;
    setSending(true);
    setError("");
    try {
      await request(`/tickets/${selected.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: draft.trim() }),
      });
      setDraft("");
      await loadMessages(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setTickets([]);
    setSelected(null);
    setMessages([]);
  }

  const styles: Record<string, React.CSSProperties> = {
    page: { minHeight: "100vh", background: "#f5f7fb", color: "#182230", fontFamily: "Arial, sans-serif", padding: "32px 5%" },
    card: { background: "#fff", border: "1px solid #e5e9f0", borderRadius: 16, padding: 24, boxShadow: "0 4px 18px #1725540a" },
    button: { background: "#3457e8", color: "#fff", border: 0, borderRadius: 9, padding: "12px 18px", cursor: "pointer", fontWeight: 600 },
    input: { width: "100%", padding: 13, border: "1px solid #dce1ea", borderRadius: 9, marginTop: 7, marginBottom: 16, fontSize: 15, boxSizing: "border-box" },
    muted: { color: "#778196", fontSize: 14 },
  };

  if (!user) {
    return (
      <main style={{ ...styles.page, display: "grid", placeItems: "center" }}>
        <form onSubmit={login} style={{ ...styles.card, width: "min(420px, 100%)", boxSizing: "border-box" }}>
          <h1 style={{ marginTop: 0 }}>Resolve<span style={{ color: "#3457e8" }}>AI</span></h1>
          <p style={styles.muted}>Customer support portal</p>
          <h2>Welcome back</h2>
          <label>Email address</label>
          <input style={styles.input} type="email" value={email} onChange={e => setEmail(e.target.value)} required />
          <label>Password</label>
          <input style={styles.input} type="password" value={password} onChange={e => setPassword(e.target.value)} required />
          {error && <p style={{ color: "#dc2626" }}>{error}</p>}
          <button style={{ ...styles.button, width: "100%" }} disabled={loading}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
          <p style={styles.muted}>Use your registered customer account.</p>
        </form>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap", marginBottom: 32 }}>
        <div>
          <h1 style={{ margin: 0 }}>Resolve<span style={{ color: "#3457e8" }}>AI</span></h1>
          <p style={styles.muted}>Customer support portal</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span>Welcome, {user.name}</span>
          <button style={{ ...styles.button, background: "#e9edff", color: "#3457e8" }} onClick={logout}>Sign out</button>
        </div>
      </header>

      {error && <p style={{ color: "#dc2626" }}>{error}</p>}
      {notice && <p style={{ color: "#15803d" }}>{notice}</p>}

      <section style={{ ...styles.card, marginBottom: 24, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: "0 0 8px" }}>Your support tickets</h2>
          <p style={styles.muted}>Create a ticket or check the progress of an existing issue.</p>
        </div>
        <button style={styles.button} onClick={() => { setShowCreate(!showCreate); setSelected(null); }}>
          + Create a ticket
        </button>
      </section>

      {showCreate && (
        <form onSubmit={createTicket} style={{ ...styles.card, marginBottom: 24 }}>
          <h2>Submit a support request</h2>
          <label>Issue title</label>
          <input style={styles.input} value={title} onChange={e => setTitle(e.target.value)} minLength={3} maxLength={150} required placeholder="Briefly describe your issue" />
          <label>Describe your issue</label>
          <textarea style={{ ...styles.input, minHeight: 130, resize: "vertical" }} value={description} onChange={e => setDescription(e.target.value)} minLength={10} maxLength={5000} required placeholder="Tell us what happened and how we can help..." />
          <button style={styles.button} disabled={loading}>{loading ? "Submitting..." : "Submit ticket"}</button>
          <button type="button" style={{ ...styles.button, background: "#eef1f6", color: "#344054", marginLeft: 10 }} onClick={() => setShowCreate(false)}>Cancel</button>
        </form>
      )}

      <div style={{ display: "grid", gridTemplateColumns: selected ? "minmax(260px, 0.8fr) minmax(320px, 1.2fr)" : "1fr", gap: 22 }}>
        <section style={styles.card}>
          <h2 style={{ marginTop: 0 }}>Ticket history ({tickets.length})</h2>
          {tickets.length === 0 ? <p style={styles.muted}>You haven't submitted any tickets yet.</p> :
            tickets.map(ticket => (
              <button key={ticket.id} onClick={() => openTicket(ticket)} style={{
                display: "block", width: "100%", textAlign: "left", padding: 16, marginBottom: 12,
                borderRadius: 12, border: selected?.id === ticket.id ? "1px solid #3457e8" : "1px solid #e5e9f0",
                background: selected?.id === ticket.id ? "#f1f4ff" : "#fff", cursor: "pointer", color: "#182230"
              }}>
                <strong>{ticket.title}</strong>
                <p style={styles.muted}>{new Date(ticket.createdAt).toLocaleString()}</p>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#3457e8" }}>{ticket.status.replace("_", " ")}</span>
                <span style={{ ...styles.muted, marginLeft: 12 }}>{ticket.priority}</span>
              </button>
            ))
          }
        </section>

        {selected && (
          <section style={styles.card}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
              <h2 style={{ marginTop: 0 }}>{selected.title}</h2>
              <button onClick={() => setSelected(null)} style={{ border: 0, background: "transparent", cursor: "pointer", color: "#667085" }}>Close</button>
            </div>
            <p style={styles.muted}>Status: {selected.status.replace("_", " ")} · Priority: {selected.priority}</p>
            <p>{selected.description}</p>
            {selected.aiSummary && <p style={{ background: "#f5f7fb", padding: 12, borderRadius: 8 }}><strong>Ticket summary:</strong> {selected.aiSummary}</p>}
            <hr style={{ border: 0, borderTop: "1px solid #e5e9f0", margin: "22px 0" }} />
            <h3>Conversation</h3>
            <div style={{ maxHeight: 300, overflowY: "auto", background: "#f7f8fb", borderRadius: 10, padding: 14 }}>
              {messages.length === 0 ? <p style={styles.muted}>No messages yet. You can send a message below.</p> :
                messages.map(message => (
                  <div key={message.id} style={{ marginBottom: 14, textAlign: message.sender.role === "CUSTOMER" ? "right" : "left" }}>
                    <div style={{ fontSize: 12, color: "#667085", marginBottom: 5 }}>{message.sender.name} · {message.sender.role}</div>
                    <span style={{ display: "inline-block", background: message.sender.role === "CUSTOMER" ? "#e7edff" : "#fff", padding: 12, borderRadius: 12, maxWidth: "90%", textAlign: "left" }}>{message.content}</span>
                    <div style={{ fontSize: 11, color: "#98a2b3", marginTop: 4 }}>{new Date(message.createdAt).toLocaleString()}</div>
                  </div>
                ))
              }
            </div>
            <form onSubmit={sendMessage} style={{ marginTop: 14 }}>
              <textarea style={{ ...styles.input, minHeight: 90, resize: "vertical" }} value={draft} onChange={e => setDraft(e.target.value)} maxLength={5000} required placeholder="Write a message to the support team..." />
              <button style={styles.button} disabled={sending || !draft.trim()}>{sending ? "Sending..." : "Send message"}</button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}

