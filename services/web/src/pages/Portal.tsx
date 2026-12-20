import { useEffect, useState } from "react";

import { api, getToken, setToken } from "../api/client";
import type { AdminPayment, MeResponse } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import PasswordField, { PasswordStrength } from "../components/PasswordField";

declare global {
  interface Window {
    google?: { accounts: { id: { initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void; renderButton: (element: HTMLElement, options: Record<string, unknown>) => void } } };
  }
}

type PortalTab = "overview" | "orders" | "notifications" | "new" | "queries";

const TABS: { id: PortalTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "orders", label: "My Orders" },
  { id: "notifications", label: "Notifications" },
  { id: "new", label: "What's New" },
  { id: "queries", label: "My Queries" },
];

/** Member self-service hub: membership, receipts, tickets, orders,
 *  notifications, weekly content and enquiry threads — in tabs. */
export default function Portal() {
  const [authed, setAuthed] = useState(Boolean(getToken()));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetStep, setResetStep] = useState<1 | 2 | 3>(1);
  const [resetMessage, setResetMessage] = useState("");
  const [error, setError] = useState("");
  const [me, setMe] = useState<MeResponse | null>(null);
  const [receipts, setReceipts] = useState<AdminPayment[]>([]);
  const [tickets, setTickets] = useState<Record<string, unknown>[]>([]);
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [emailOptIn, setEmailOptIn] = useState(true);
  const [saved, setSaved] = useState("");
  const [tab, setTab] = useState<PortalTab>("overview");
  const [orders, setOrders] = useState<Record<string, unknown>[]>([]);
  const [notifs, setNotifs] = useState<Record<string, unknown>[]>([]);
  const [activity, setActivity] = useState<Record<string, unknown> | null>(null);
  const [enquiries, setEnquiries] = useState<Record<string, unknown>[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyFiles, setReplyFiles] = useState<Record<string, File | null>>({});
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [deactPassword, setDeactPassword] = useState("");
  const [deactMessage, setDeactMessage] = useState("");
  const poll = usePaymentPoll();

  async function loadProfile() {
    try {
      const [profile, r, tk] = await Promise.all([api.me(), api.myReceipts(), api.myTickets()]);
      setMe(profile);
      setReceipts(r.results);
      setTickets(tk.results);
      api.myProfile().then((p) => setAvatarUrl((p.avatar_url as string | null) ?? null)).catch(() => undefined);
      if (profile.member) {
        setSmsOptIn(Boolean(profile.member.sms_opt_in));
        setEmailOptIn(Boolean(profile.member.email_opt_in));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your portal.");
    }
  }

  useEffect(() => {
    if (!authed) return;
    void loadProfile();
    // Eagerly load every hub tab so badges/counts are correct immediately
    // and content is already there when a tab is opened.
    api.meOrders().then((r) => setOrders(r.results)).catch(() => undefined);
    api.meNotifications().then((r) => setNotifs(r.results)).catch(() => undefined);
    api.meActivity().then(setActivity).catch(() => undefined);
    api.meEnquiries().then((r) => setEnquiries(r.results)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  useEffect(() => {
    if (!authed) return;
    if (tab === "orders") api.meOrders().then((r) => setOrders(r.results)).catch(() => setOrders([]));
    if (tab === "notifications") api.meNotifications().then((r) => setNotifs(r.results)).catch(() => setNotifs([]));
    if (tab === "new") api.meActivity().then(setActivity).catch(() => setActivity(null));
    if (tab === "queries") api.meEnquiries().then((r) => setEnquiries(r.results)).catch(() => setEnquiries([]));
  }, [authed, tab]);

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || authed || mode === "reset") return;
    const mount = () => {
      const host = document.getElementById("google-member-signin");
      if (!host || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: ({ credential }) => {
          void (async () => {
            setError("");
            try {
              const res = await api.googleSignIn(credential);
              setToken(res.token);
              setAuthed(true);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Google sign-in failed.");
            }
          })();
        },
      });
      window.google.accounts.id.renderButton(host, { theme: "outline", size: "large", shape: "rectangular", width: 320, text: "continue_with" });
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity="true"]');
    if (existing) { existing.addEventListener("load", mount, { once: true }); mount(); return; }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.googleIdentity = "true";
    script.onload = mount;
    document.head.append(script);
  }, [authed, mode]);

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      if (mode === "login") {
        await api.login(username, password);
      } else {
        if (password !== confirmPassword) { setError("Passwords do not match — please re-enter the same password twice."); return; }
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
        <p>Sign in to see your membership, orders, notifications, receipts and event tickets — and to keep in touch with the team.</p>
        <div className="cta-row">
          <button className={mode === "login" ? "btn primary" : "btn"} onClick={() => setMode("login")}>
            Sign in
          </button>
          <button className={mode === "register" ? "btn primary" : "btn"} onClick={() => setMode("register")}>
            Create account
          </button>
        </div>
        {mode === "reset" ? (
          <div className="form-card">
            <h2>Reset your password</h2>
            <p className="muted">
              Enter the email on your account — we’ll send a one-time code to it.
              Entering that code confirms it’s you and lets you set a new password.
              Codes expire in 15 minutes; every device will be signed out after a reset.
            </p>
            {resetStep === 1 && (
              <form onSubmit={async (e) => {
                e.preventDefault();
                setError(""); setResetMessage("");
                try {
                  const res = await api.requestPasswordReset(resetEmail.trim());
                  setResetMessage(res.message);
                  setResetStep(2);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not request a reset code.");
                }
              }}>
                <label>
                  Account email
                  <input type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} required autoComplete="email" />
                </label>
                {resetMessage && <p className="status">{resetMessage}</p>}
                {error && <p className="error">{error}</p>}
                <button type="submit" className="btn primary">Send reset code</button>
              </form>
            )}
            {resetStep === 2 && (
              <form onSubmit={async (e) => {
                e.preventDefault();
                setError("");
                if (resetNewPassword !== resetConfirmPassword) { setError("Passwords do not match — please enter the same new password twice."); return; }
                try {
                  const res = await api.confirmPasswordReset(resetEmail.trim(), resetCode.trim(), resetNewPassword);
                  setResetMessage(res.message);
                  setResetStep(3);
                  setResetCode(""); setResetNewPassword(""); setResetConfirmPassword("");
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not reset your password.");
                }
              }}>
                <label>
                  One-time code from your email
                  <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={resetCode} onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ""))} required />
                </label>
                <PasswordField
                  label="New password (12+ characters)"
                  value={resetNewPassword}
                  onChange={setResetNewPassword}
                  required
                  autoComplete="new-password"
                  minLength={12}
                />
                <PasswordStrength password={resetNewPassword} email={resetEmail} />
                <PasswordField
                  label="Confirm new password"
                  value={resetConfirmPassword}
                  onChange={setResetConfirmPassword}
                  required
                  autoComplete="new-password"
                  minLength={12}
                />
                {resetConfirmPassword && resetNewPassword !== resetConfirmPassword && (
                  <p className="error">Passwords do not match.</p>
                )}
                {resetMessage && <p className="status">{resetMessage}</p>}
                {error && <p className="error">{error}</p>}
                <button type="submit" className="btn primary">Set new password</button>
              </form>
            )}
            {resetStep === 3 && (
              <>
                {resetMessage && <p className="status">{resetMessage}</p>}
                <p className="muted">For your security you’ve been signed out everywhere — sign in with the new password.</p>
              </>
            )}
            <p>
              <button type="button" className="linklike" onClick={() => { setMode("login"); setResetStep(1); setResetMessage(""); setError(""); }}>
                ← Back to sign in
              </button>
            </p>
          </div>
        ) : (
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
            <div className="auth-divider"><span>or</span></div>
            <div id="google-member-signin" />
            {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
              <p className="muted">Google sign-in creates your member account on first use and links it to any membership under the same email.</p>
            ) : (
              <p className="muted">Google sign-in is not configured in this build yet — use your email and password, or “Forgot your password?” for an email-code reset.</p>
            )}
            {mode === "login" && (
              <p>
                <button type="button" className="linklike" onClick={() => { setMode("reset"); setError(""); }}>
                  Forgot your password?
                </button>
              </p>
            )}
          </form>
        )}
      </main>
    );
  }

  const member = me?.member;
  const articles = (activity?.articles ?? []) as Record<string, unknown>[];
  const media = (activity?.media ?? []) as Record<string, unknown>[];
  const livePetitions = (activity?.petitions ?? []) as Record<string, unknown>[];
  const upcoming = (activity?.events ?? []) as Record<string, unknown>[];

  return (
    <main className="wide-page">
      <div className="mail-card-head">
        <h1>Member portal</h1>
        <button
          className="btn small"
          onClick={() => { void api.logout().catch(() => undefined); setToken(null); setAuthed(false); }}
        >
          Sign out
        </button>
      </div>
      {error && <p className="error">{error}</p>}

      <div
        className="filter-tabs portal-tabs"
        role="tablist"
        aria-label="Portal sections"
        onKeyDown={(e) => {
          const idx = TABS.findIndex((t) => t.id === tab);
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const delta = e.key === "ArrowRight" ? 1 : -1;
            const next = TABS[(idx + delta + TABS.length) % TABS.length];
            setTab(next.id);
            document.getElementById(`portal-tab-${next.id}`)?.focus();
          }
        }}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`portal-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="portal-panel"
            tabIndex={tab === t.id ? 0 : -1}
            className={tab === t.id ? "filter-tab active" : "filter-tab"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === "notifications" && notifs.length ? ` (${notifs.length})` : ""}
            {t.id === "orders" && orders.length ? ` (${orders.length})` : ""}
          </button>
        ))}
      </div>

      <div id="portal-panel" role="tabpanel" aria-labelledby={`portal-tab-${tab}`}>
      {tab === "overview" && (
        <>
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

          <section className="form-card">
            <h2>My profile</h2>
            <div className="profile-avatar-row">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Your profile picture" className="avatar-img" />
              ) : (
                <span className="avatar-placeholder" aria-hidden="true">{String(member?.full_name ?? "?").slice(0, 1).toUpperCase()}</span>
              )}
              <div>
                <label className="btn small">
                  📷 Update picture
                  <input type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Upload profile picture"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const r = await api.uploadAvatar(f);
                        setAvatarUrl((r.avatar_url as string | null) ?? null);
                        setSaved("Profile picture updated.");
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Picture upload failed.");
                      }
                    }} />
                </label>
                <p className="muted">PNG, JPG, GIF or WebP, up to 5 MB.</p>
                {saved && <p className="status">{saved}</p>}
              </div>
            </div>
            <div className="danger-zone">
              <h3>Deactivate my account</h3>
              <p className="muted">
                This signs you out everywhere and blocks sign-in immediately. The account
                (and your member profile) is permanently deleted after 90 days unless
                AIK staff reactivate it sooner. Confirm with your password:
              </p>
              <label>
                Password
                <input type="password" value={deactPassword} onChange={(e) => setDeactPassword(e.target.value)} autoComplete="current-password" />
              </label>
              {deactMessage && <p className="error">{deactMessage}</p>}
              <button type="button" className="btn small danger"
                onClick={async () => {
                  if (!deactPassword) { setDeactMessage("Enter your password to confirm."); return; }
                  if (!window.confirm("Deactivate your account? You will be signed out everywhere.")) return;
                  try {
                    await api.deactivateAccount(deactPassword);
                    setToken(null);
                    setAuthed(false);
                  } catch (err) {
                    setDeactMessage(err instanceof Error ? err.message : "Could not deactivate.");
                  }
                }}>
                Deactivate account
              </button>
            </div>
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
            <button type="submit" className="btn">Save preferences</button>
          </form>

          <h2>My receipts</h2>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Reference</th><th>Purpose</th><th>Amount</th><th>Status</th><th>Receipt</th></tr></thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id}><td>{r.reference}</td><td>{r.purpose}</td><td>{r.amount_ksh}</td><td>{r.status}</td><td>{r.mpesa_receipt ?? "—"}</td></tr>
              ))}
            </tbody>
          </table></div>
          {receipts.length === 0 && <p className="muted">No receipts yet.</p>}

          <h2>My event tickets</h2>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Event</th><th>Ticket</th><th>Status</th><th></th></tr></thead>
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
          </table></div>
          {tickets.length === 0 && <p className="muted">No tickets yet — <a href="/events">browse events</a>.</p>}
        </>
      )}

      {tab === "orders" && (
        <section>
          <h2>My orders &amp; shipment progress</h2>
          {orders.length === 0 && <p className="muted">No orders yet — <a href="/shop">visit the shop</a>.</p>}
          {orders.map((o) => {
            const steps = (o.progress_steps as string[] | undefined) ?? [];
            const cur = Number(o.progress_step ?? -1);
            return (
              <article key={String(o.id)} className="order-card">
                <div className="mail-card-head">
                  <strong>{String(o.reference)}</strong>
                  <span className="muted">{String(o.product_name ?? o.bundle_name ?? "")} × {String(o.quantity)} · KES {Number(o.amount_ksh ?? 0).toLocaleString()}</span>
                </div>
                <div className="shipment-steps">
                  {steps.map((s, i) => <span key={s} className={i <= cur ? "ship-step done" : "ship-step"}>{s.replace(/_/g, " ")}</span>)}
                </div>
                <p className="muted">
                  Status: <strong>{String(o.status)}</strong>
                  {o.shipment_carrier ? ` · ${String(o.shipment_carrier)}` : ""}
                  {o.shipment_tracking_code ? ` · ${String(o.shipment_tracking_code)}` : ""}
                </p>
              </article>
            );
          })}
        </section>
      )}

      {tab === "notifications" && (
        <section>
          <h2>Notifications</h2>
          {notifs.length === 0 && <p className="muted">No notifications yet — receipts and fund updates will land here.</p>}
          {notifs.map((n) => (
            <article key={String(n.id)} className="mail-card">
              <div className="mail-card-head">
                <strong>{String(n.subject || n.channel)}</strong>
                <small className="muted">{String(n.channel)} · {n.created_at ? new Date(String(n.created_at)).toLocaleString() : ""}</small>
              </div>
              <p className="notif-body">{String(n.body ?? "").length > 600 ? `${String(n.body).slice(0, 600)}…` : String(n.body ?? "")}</p>
            </article>
          ))}
        </section>
      )}

      {tab === "new" && (
        <section>
          <h2>What's new this week</h2>
          {!activity && <p className="muted">Loading…</p>}
          {activity && (
            <>
              <h3>Articles &amp; blog</h3>
              <div className="card-grid">
                {articles.map((a) => (
                  <article key={String(a.id)}><h3><a href={`/news/${String(a.slug)}`}>{String(a.title)}</a></h3><p className="muted">{String(a.category)}</p></article>
                ))}
              </div>
              {articles.length === 0 && <p className="muted">No new articles this week.</p>}

              <h3>Media library</h3>
              <div className="card-grid">
                {media.map((m) => (
                  <article key={String(m.id)}><h3><a href={`/media/${String(m.slug)}`}>{String(m.title)}</a></h3><p className="muted">{String(m.kind).replace(/_/g, " ")}</p></article>
                ))}
              </div>
              {media.length === 0 && <p className="muted">No new media this week.</p>}

              <h3>Petitions needing you</h3>
              <div className="card-grid">
                {livePetitions.map((pt) => (
                  <article key={String(pt.id)}><h3><a href={`/petitions/${String(pt.slug)}`}>{String(pt.title)}</a></h3><p className="muted">{String(pt.signature_count)} signatures</p></article>
                ))}
              </div>
              {livePetitions.length === 0 && <p className="muted">No live petitions right now.</p>}

              <h3>Coming up</h3>
              <div className="card-grid">
                {upcoming.map((e) => (
                  <article key={String(e.id)}><h3><a href={`/events/${String(e.slug)}`}>{String(e.title)}</a></h3><p className="muted">{e.starts_at ? new Date(String(e.starts_at)).toLocaleString() : ""}</p></article>
                ))}
              </div>
              {upcoming.length === 0 && <p className="muted">No upcoming events scheduled.</p>}
            </>
          )}
        </section>
      )}

      {tab === "queries" && (
        <section>
          <h2>My chats &amp; queries</h2>
          <p className="muted">Conversations you've started with the AIK team — replies from staff appear here, and you can reply in the same thread.</p>
          {enquiries.length === 0 && <p className="muted">No queries yet — <a href="/contact">send us a message</a> and it will show up here.</p>}
          {enquiries.map((eq) => {
            const messages = (eq.thread_messages as Record<string, unknown>[] | undefined) ?? [];
            const draft = replyDrafts[String(eq.id)] ?? "";
            return (
              <article key={String(eq.id)} className="mail-card">
                <div className="mail-card-head">
                  <strong>{String(eq.subject || eq.type)} — {String(eq.status)}</strong>
                  <small className="muted">{eq.created_at ? new Date(String(eq.created_at)).toLocaleDateString() : ""}</small>
                </div>
                <p>{String(eq.message ?? "")}</p>
                {messages.map((m) => (
                  <div key={String(m.id)} className="thread-msg">
                    <strong>{String(m.author_name ?? "AIK team")}</strong>
                    <p>{String(m.body)}</p>
                    {m.attachment_url ? <PortalAttachment name={String(m.attachment_name ?? "file")} url={String(m.attachment_url)} /> : null}
                  </div>
                ))}
                <form onSubmit={async (ev) => {
                  ev.preventDefault();
                  const file = replyFiles[String(eq.id)] ?? null;
                  if (!draft.trim() && !file) return;
                  try {
                    await api.replyMeEnquiry(Number(eq.id), draft.trim(), file);
                    setReplyDrafts((d) => ({ ...d, [String(eq.id)]: "" }));
                    setReplyFiles((d) => ({ ...d, [String(eq.id)]: null }));
                    const r = await api.meEnquiries();
                    setEnquiries(r.results);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not send your reply.");
                  }
                }} className="chat-input-row">
                  <input value={draft} onChange={(e) => setReplyDrafts((d) => ({ ...d, [String(eq.id)]: e.target.value }))} placeholder="Reply to the team…" aria-label="Reply to enquiry" />
                  <label className="btn small" title="Attach a document, image or audio file (max 25 MB)">
                    📎
                    <input type="file" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip" aria-label="Attach a file"
                      onChange={(e) => setReplyFiles((d) => ({ ...d, [String(eq.id)]: e.target.files?.[0] ?? null }))} />
                  </label>
                  {replyFiles[String(eq.id)] && <small className="muted">{replyFiles[String(eq.id)]!.name}</small>}
                  <button type="submit" className="btn small primary">Send</button>
                </form>
              </article>
            );
          })}
        </section>
      )}
      </div>
    </main>
  );
}


function PortalAttachment({ name, url }: { name: string; url: string }) {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  if (["mp3", "ogg", "wav", "m4a", "webm"].includes(ext)) {
    return (
      <p className="portal-attach">
        <span>🎵 {name}</span>
        <audio controls src={url} />
      </p>
    );
  }
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) {
    return (
      <p className="portal-attach">
        <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={name} className="chat-image" /></a>
      </p>
    );
  }
  const icon = ext === "pdf" ? "📕" : ["doc", "docx"].includes(ext) ? "📘"
    : ["xls", "xlsx", "csv"].includes(ext) ? "📗"
    : ["ppt", "pptx"].includes(ext) ? "📙" : "📄";
  return (
    <p className="portal-attach">
      <a className="chat-attach-chip" href={url} target="_blank" rel="noreferrer">{icon} {name} ↓</a>
    </p>
  );
}
