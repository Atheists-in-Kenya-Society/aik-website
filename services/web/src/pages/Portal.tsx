import { useEffect, useState } from "react";

import { api, getToken, setToken } from "../api/client";
import type { AdminPayment, MeResponse } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";

/** Member self-service: profile, receipts, tickets, preferences, renewal. */
export default function Portal() {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [me, setMe] = useState<MeResponse | null>(null);
  const [receipts, setReceipts] = useState<AdminPayment[]>([]);
  const [tickets, setTickets] = useState<Record<string, unknown>[]>([]);
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [emailOptIn, setEmailOptIn] = useState(true);
  const [saved, setSaved] = useState("");
  const poll = usePaymentPoll();

  async function loadProfile() {
    try {
      const [profile, r, tk] = await Promise.all([api.me(), api.myReceipts(), api.myTickets()]);
      setMe(profile);
      setReceipts(r.results);
      setTickets(tk.results);
      if (profile.member) {
        setSmsOptIn(Boolean(profile.member.sms_opt_in));
        setEmailOptIn(Boolean(profile.member.email_opt_in));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your portal.");
    }
  }

  useEffect(() => {
    if (authed) void loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      if (mode === "login") {
        await api.login(username, password);
      } else {
        const res = await api.registerAccount({ username, password, email });
        setToken(res.token);
      }
      setAuthed(true);
    } catch {
      setError("Sign-in failed. Check your details (staff use the Staff page).");
    }
  }

  async function savePrefs(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.updateMe({ sms_opt_in: smsOptIn, email_opt_in: emailOptIn });
      setSaved("Preferences saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    }
  }

  async function renew() {
    setError("");
    try {
      const res = await api.renewMembership();
      poll.start(res.checkout_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Renewal could not start.");
    }
  }

  if (!authed) {
    return (
      <main className="narrow">
        <h1>Member portal</h1>
        <p>Sign in to see your membership, receipts and event tickets, update preferences, or renew.</p>
        <div className="cta-row">
          <button className={mode === "login" ? "btn primary" : "btn"} onClick={() => setMode("login")}>
            Sign in
          </button>
          <button className={mode === "register" ? "btn primary" : "btn"} onClick={() => setMode("register")}>
            Create account
          </button>
        </div>
        <form onSubmit={submitAuth} className="form-card">
          <label>
            Username
            <input value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="username" />
          </label>
          {mode === "register" && (
            <label>
              Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
          )}
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn primary">
            {mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
      </main>
    );
  }

  const member = me?.member;
  return (
    <main>
      <h1>Member portal</h1>
      <p>
        <button
          className="btn"
          onClick={() => {
            setToken(null);
            setAuthed(false);
          }}
        >
          Sign out
        </button>
      </p>
      {error && <p className="error">{error}</p>}

      <section className="form-card">
        <h2>My membership</h2>
        {me && !me.has_profile && <p>No member profile linked yet — join AIK first, then sign in with the same email.</p>}
        {member && (
          <>
            <p>
              <strong>{String(member.full_name ?? "")}</strong> · {String(member.member_ref ?? "")} ·{" "}
              {String(member.status ?? "")}
              {member.expiry_date ? ` · renews ${String(member.expiry_date)}` : ""}
            </p>
            <button type="button" className="btn primary" onClick={() => void renew()}>
              Renew with M-Pesa
            </button>
            {poll.state.phase !== "idle" && (
              <p className="status" role="status">
                {pollMessage(poll.state, "Asante! Your renewal is confirmed.")}
              </p>
            )}
          </>
        )}
      </section>

      <form onSubmit={savePrefs} className="form-card">
        <h2>Communication preferences</h2>
        <label className="check">
          <input type="checkbox" checked={smsOptIn} onChange={(e) => setSmsOptIn(e.target.checked)} />
          SMS me about membership &amp; events
        </label>
        <label className="check">
          <input type="checkbox" checked={emailOptIn} onChange={(e) => setEmailOptIn(e.target.checked)} />
          Email me about membership &amp; events
        </label>
        {saved && <p className="status">{saved}</p>}
        <button type="submit" className="btn">
          Save preferences
        </button>
      </form>

      <h2>My receipts</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Reference</th>
            <th>Purpose</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Receipt</th>
          </tr>
        </thead>
        <tbody>
          {receipts.map((r) => (
            <tr key={r.id}>
              <td>{r.reference}</td>
              <td>{r.purpose}</td>
              <td>{r.amount_ksh}</td>
              <td>{r.status}</td>
              <td>{r.mpesa_receipt ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>My event tickets</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Event</th>
            <th>Ticket</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((tk, i) => (
            <tr key={i}>
              <td>{String(tk.event_title ?? tk.event ?? "")}</td>
              <td>{String(tk.ticket_code ?? "")}</td>
              <td>{String(tk.status ?? "confirmed")}</td>
              <td>{tk.google_calendar_url ? <a className="btn small" href={String(tk.google_calendar_url)} target="_blank" rel="noreferrer">Google Calendar</a> : null}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
