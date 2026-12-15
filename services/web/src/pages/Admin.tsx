import { useCallback, useEffect, useState } from "react";

import ArticleEditor from "../components/ArticleEditor";
import { BarList, Donut, LineChart } from "../components/Charts";
import { api, getToken, setToken } from "../api/client";
import type {
  AdminMember, AdminPayment, AnalyticsDashboard, Article, Fund, MediaItem, Petition,
} from "../api/types";

type Row = Record<string, unknown>;
declare global {
  interface Window { google?: { accounts: { id: { initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void; renderButton: (element: HTMLElement, options: Record<string, unknown>) => void } } } }
}
type SectionId =
  | "overview" | "visitors" | "payments" | "members" | "funds" | "expenses"
  | "pledges" | "petitions" | "media" | "content" | "events" | "shop"
  | "enquiries" | "notifications" | "staff" | "security" | "settings";

const SECTIONS: { id: SectionId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "visitors", label: "Visitors" },
  { id: "payments", label: "Donations & Payments" },
  { id: "funds", label: "Funds & Cases" },
  { id: "expenses", label: "Expenses" },
  { id: "pledges", label: "Pledges" },
  { id: "members", label: "Members" },
  { id: "events", label: "Events & RSVPs" },
  { id: "petitions", label: "Petitions" },
  { id: "media", label: "Media Library" },
  { id: "content", label: "Articles & Blog" },
  { id: "shop", label: "Shop Orders" },
  { id: "enquiries", label: "Enquiries & Volunteers" },
  { id: "notifications", label: "Notifications" },
  { id: "staff", label: "Staff & roles" },
  { id: "security", label: "Security & sign-in" },
  { id: "settings", label: "Settings & Providers" },
];

const ICONS: Record<SectionId, string> = {
  overview: "M3 3h7v7H3z M14 3h7v4h-7z M14 10h7v11h-7z M3 14h7v7H3z",
  visitors: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  payments: "M3 5h18v14H3z M3 9h18 M7 15h4",
  funds: "M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  expenses: "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h4",
  pledges: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z",
  members: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8",
  events: "M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h3 M8 18h5",
  petitions: "M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4",
  media: "M3 5h18v14H3z M10 9l5 3-5 3z",
  content: "M4 3h16v18H4z M8 7h8 M8 11h8 M8 15h5",
  shop: "M3 4h2l2.2 11h11.6L21 8H6 M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2 M18 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2",
  enquiries: "M3 5h18v14H3z M3 7l9 6 9-6",
  notifications: "M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.8.4l-.1.1h-3.4l-.1-.2a1.7 1.7 0 0 0-1.5-1l-.2.1-2.9-1.7.1-.2a1.7 1.7 0 0 0-.4-1.8l-.1-.1v-3.4l.2-.1a1.7 1.7 0 0 0 1-1.5l-.1-.2 1.7-2.9.2.1a1.7 1.7 0 0 0 1.8-.4l.1-.1h3.4l.1.2a1.7 1.7 0 0 0 1.5 1l.2-.1 2.9 1.7-.1.2a1.7 1.7 0 0 0 .4 1.8l.1.1V15z",
  staff: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M19 8v6 M16 11h6",
  security: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4",
};

function SectionIcon({ id }: { id: SectionId }) {
  return <svg className="staff-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[id]} /></svg>;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

function GenericTable({ rows, cols }: { rows: Row[]; cols: string[] }) {
  if (!rows.length) return <p className="muted">No records yet.</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{cols.map((c) => <td key={c}>{cell(r[c])}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusChart({ values }: { values: Record<string, number> }) {
  const entries = Object.entries(values ?? {});
  const maximum = Math.max(1, ...entries.map(([, value]) => Number(value) || 0));
  if (!entries.length) return <p className="muted">No membership status data yet.</p>;
  return <div className="status-chart" role="img" aria-label="Members by membership status">
    {entries.map(([label, value]) => <div className="status-column" key={label}>
      <b>{value}</b><div className="status-column-track"><i style={{ height: `${Math.max(4, (Number(value) / maximum) * 100)}%` }} /></div><span>{label.replaceAll("_", " ")}</span>
    </div>)}
  </div>;
}

/**
 * Unified staff portal at /staff (Phase 3+ complete): a sidebar workspace —
 * no endless scroll — covering visitors, donations/funds, expenses, pledges,
 * members, events, petitions (with attachments), media, the article editor,
 * shop, enquiries and notifications. Role restrictions are enforced by the
 * APIs; this UI simply hides actions the server would reject.
 */
export default function Admin({ onPreview }: { onPreview: () => void }) {
  const [section, setSection] = useState<SectionId>("overview");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState("");
  const [challengeMethod, setChallengeMethod] = useState<"email" | "totp">("email");
  const [emailHint, setEmailHint] = useState("");
  const [otp, setOtp] = useState("");
  const [inviteToken, setInviteToken] = useState(() => new URLSearchParams(window.location.search).get("invite") ?? "");
  const [invitePassword, setInvitePassword] = useState("");
  const [staffUsers, setStaffUsers] = useState<Row[]>([]);
  const [staffInvites, setStaffInvites] = useState<Row[]>([]);
  const [inboundEmails, setInboundEmails] = useState<Row[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Content Editor");
  const [staffRoles, setStaffRoles] = useState<string[]>([]);
  const [queryTab, setQueryTab] = useState<"website" | "email">("website");
  const [securityState, setSecurityState] = useState<Row | null>(null);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loggedIn, setLoggedIn] = useState(Boolean(getToken()));
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [attendees, setAttendees] = useState<Row[]>([]);
  const [subscribers, setSubscribers] = useState<Row[]>([]);
  const [enquiries, setEnquiries] = useState<Row[]>([]);
  const [notifications, setNotifications] = useState<Row[]>([]);
  const [stats, setStats] = useState<AnalyticsDashboard | null>(null);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [expenses, setExpenses] = useState<Row[]>([]);
  const [pledges, setPledges] = useState<Row[]>([]);
  const [petitions, setPetitions] = useState<Petition[]>([]);
  const [signatures, setSignatures] = useState<Row[]>([]);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [articles, setArticles] = useState<Article[]>([]);
  const [orders, setOrders] = useState<Row[]>([]);
  const [providers, setProviders] = useState<Row | null>(null);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [timeseries, setTimeseries] = useState<{ labels: string[]; series: Record<string, number[]> } | null>(null);
  const [eventsList, setEventsList] = useState<Row[]>([]);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [memberType, setMemberType] = useState("individual");
  const [memberExpiry, setMemberExpiry] = useState("");
  const [statusMemberId, setStatusMemberId] = useState("");
  const [statusValue, setStatusValue] = useState("suspended");

  const load = useCallback(async () => {
    setError("");
    const settle = async <T,>(p: Promise<T>, apply: (v: T) => void) => {
      try { apply(await p); } catch { /* role-gated sections stay empty */ }
    };
    await Promise.all([
      settle(api.analytics(), setStats),
      settle(api.adminPayments(), (r) => setPayments(r.results)),
      settle(api.adminMembers(), (r) => setMembers(r.results)),
      settle(api.adminAttendees(), (r) => setAttendees(r.results)),
      settle(api.adminSubscribers(), (r) => setSubscribers(r.results)),
      settle(api.adminEnquiries(), (r) => setEnquiries(r.results)),
      settle(api.adminNotifications(), (r) => setNotifications(r.results)),
      settle(api.listFunds(), (r) => setFunds(r.results)),
      settle(api.adminExpenses(), (r) => setExpenses(r.results)),
      settle(api.adminPledges(), (r) => setPledges(r.results)),
      settle(api.adminPetitions(), (r) => setPetitions(r.results)),
      settle(api.adminSignatures(), (r) => setSignatures(r.results)),
      settle(api.listMedia(), (r) => setMediaItems(r.results)),
      settle(api.adminArticles(), (r) => setArticles(r.results)),
      settle(api.adminOrders(), (r) => setOrders(r.results)),
      settle(api.providerStatus(), (r) => setProviders(r)),
      settle(api.staffDirectory(), (r) => setStaffUsers(r.results)),
      settle(api.staffInvites(), (r) => { setStaffInvites(r.results); setStaffRoles(r.roles); }),
      settle(api.adminInboundEmails(), (r) => setInboundEmails(r.results)),
      settle(api.staffSecurity(), setSecurityState),
      settle(api.timeseries(30), setTimeseries),
      settle(api.listEvents(), (r) => setEventsList(r.results as unknown as Row[])),
    ]);
  }, []);

  useEffect(() => {
    if (loggedIn) void load();
  }, [loggedIn, load]);

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || loggedIn || inviteToken || challenge) return;
    const mount = () => {
      const host = document.getElementById("google-staff-signin");
      if (!host || !window.google) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: ({ credential }) => { void beginLogin({ credential }); } });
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
  }, [loggedIn, inviteToken, challenge]);

  async function beginLogin(data: Record<string, string>) {
    setError("");
    try {
      const result = await api.staffLogin(data);
      setChallenge(result.challenge);
      setChallengeMethod(result.method);
      setEmailHint(result.email_hint);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Staff sign-in failed.");
    }
  }

  async function login(ev: React.FormEvent) {
    ev.preventDefault();
    await beginLogin({ username, password });
  }

  async function verifyStaffLogin(ev: React.FormEvent) {
    ev.preventDefault();
    setError("");
    try {
      const result = await api.staffVerify(challenge, otp);
      setToken(result.token);
      setLoggedIn(true);
      setChallenge("");
    } catch (err) { setError(err instanceof Error ? err.message : "That code is invalid or expired."); }
  }

  async function act(label: string, fn: () => Promise<unknown>) {
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(`${label} — done.`);
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `${label} failed.`);
    }
  }

  // Forms (fund / expense / petition / media / petition-attachment)
  const [fundForm, setFundForm] = useState({ title: "", slug: "", description: "", goal_ksh: "" });
  const [expenseForm, setExpenseForm] = useState({
    fund: "", title: "", category: "operations", amount_ksh: "", payee: "",
    expense_date: "", method: "mpesa", receipt_ref: "",
  });
  const [petitionForm, setPetitionForm] = useState({
    title: "", slug: "", summary: "", the_ask: "", target_authority: "", goal_count: "1000",
  });
  const [attachForm, setAttachForm] = useState({ slug: "", title: "", kind: "document", external_url: "" });
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [mediaForm, setMediaForm] = useState({
    title: "", slug: "", kind: "video", origin: "created", creator: "",
    external_url: "", embed_url: "", access: "public",
  });
  const [mediaFile, setMediaFile] = useState<File | null>(null);

  const badges: Partial<Record<SectionId, number>> = {
    expenses: expenses.filter((e) => e.status === "draft").length,
    pledges: pledges.filter((p) => p.status === "new").length,
    enquiries: enquiries.filter((e) => e.status === "new").length,
    payments: payments.filter((p) => p.status === "pending").length,
    petitions: signatures.length,
  };

  if (!loggedIn) {
    if (inviteToken) return (
      <main className="narrow staff-auth-page">
        <span className="eyebrow">AIK staff workspace</span><h1>Accept your invitation</h1>
        <p>Create a strong password to activate your staff account. You’ll verify sign-ins with email OTP or an authenticator app.</p>
        <form className="form-card" onSubmit={(ev) => { ev.preventDefault(); void api.acceptStaffInvite(inviteToken, invitePassword).then(() => { setInviteToken(""); window.history.replaceState({}, "", "/staff"); setNotice("Invitation accepted. Sign in to continue."); }).catch((err) => setError(err instanceof Error ? err.message : "Invitation could not be accepted.")); }}>
          <label>Password<input type="password" minLength={12} autoComplete="new-password" value={invitePassword} onChange={(ev) => setInvitePassword(ev.target.value)} required /></label>
          {error && <p className="error">{error}</p>}{notice && <p className="status">{notice}</p>}
          <button className="btn primary">Activate staff account</button>
        </form>
      </main>
    );
    return (
      <main className="narrow staff-auth-page">
        <span className="eyebrow">AIK staff workspace</span>
        <h1>{challenge ? "Verify it’s you" : "Staff sign-in"}</h1>
        <p>{challenge ? challengeMethod === "totp" ? "Enter the current code from your authenticator app." : `A one-time code was sent to ${emailHint}.` : "Manage the AIK website, members, services and communications."}</p>
        {challenge ? <form onSubmit={(ev) => void verifyStaffLogin(ev)} className="form-card">
          <label>{challengeMethod === "totp" ? "Authenticator code" : "Email verification code"}<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(ev) => setOtp(ev.target.value.replace(/\D/g, ""))} required /></label>
          {error && <p className="error">{error}</p>}
          <div className="cta-row"><button className="btn primary">Verify and sign in</button><button type="button" className="btn" onClick={() => { setChallenge(""); setOtp(""); setError(""); }}>Back</button></div>
        </form> : <>
          <form onSubmit={login} className="form-card">
            <label>Email or username<input value={username} onChange={(ev) => setUsername(ev.target.value)} required autoComplete="username" /></label>
            <label>Password<input type="password" value={password} onChange={(ev) => setPassword(ev.target.value)} required autoComplete="current-password" /></label>
            {error && <p className="error">{error}</p>}
            <button type="submit" className="btn primary">Continue securely</button>
            <div className="auth-divider"><span>or continue with</span></div><div id="google-staff-signin" />
            {!import.meta.env.VITE_GOOGLE_CLIENT_ID && <p className="muted">Google sign-in becomes available when the Google OAuth client ID is configured.</p>}
          </form>
        </>}
      </main>
    );
  }

  const f = {
    fund: (k: keyof typeof fundForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setFundForm({ ...fundForm, [k]: e.target.value }),
  };

  return (
    <main className="staff-main">
      <div className="staff-layout">
        <aside className="staff-sidebar" aria-label="Staff sections">
          <div className="staff-sidebar-head">
            <strong><img src="/aik-logo.png" alt="" /> AIK Staff</strong>
            <span>Management workspace</span>
          </div>
          <nav className="staff-nav">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                className={section === s.id ? "active" : ""}
                onClick={() => { setSection(s.id); setNotice(""); setError(""); }}
              >
                <SectionIcon id={s.id} />
                {s.label}
                {badges[s.id] ? <span className="staff-badge">{badges[s.id]}</span> : null}
              </button>
            ))}
          </nav>
          <div className="staff-sidebar-foot">
            <button className="btn small preview-switch" onClick={onPreview}>↗ Preview website</button>
            <button className="btn small" onClick={() => void load()}>Refresh data</button>
            <button
              className="btn small"
              onClick={() => { setToken(null); setLoggedIn(false); }}
            >
              Sign out
            </button>
          </div>
        </aside>

        <section className="staff-content">
          {error && <p className="error">{error}</p>}
          {notice && <p className="status">{notice}</p>}

          {section === "overview" && (
            <>
              <h1>Overview</h1>
              <div className="cta-row">
                <button className="btn small" onClick={() => void api.exportCsv("/api/payments/export/", "aik-payments.csv")}>Payments CSV</button>
                <button className="btn small" onClick={() => void api.exportCsv("/api/payments/expenses/export/", "aik-expenses.csv")}>Expenses CSV</button>
                <button className="btn small" onClick={() => void api.exportCsv("/api/memberships/export/", "aik-members.csv")}>Members CSV</button>
                <button className="btn small" onClick={() => void api.exportCsv("/api/events/attendees/export/", "aik-attendees.csv")}>Attendees CSV</button>
                <button className="btn small" onClick={() => void api.exportCsv("/api/petitions/signatures/export/", "aik-signatures-masked.csv")}>Signatures (masked) CSV</button>
              </div>
              {stats ? (
                <>
                <div className="card-grid">
                  <article><h2>Money in (paid)</h2><p className="big">KES {stats.payments.paid_total_ksh.toLocaleString()}</p>
                    <p className="muted">Last {stats.payments.period_days}d: KES {stats.payments.paid_last_30d_ksh.toLocaleString()} · {stats.payments.pending} pending · verified spent KES {(stats.finance?.expenses_verified_ksh ?? 0).toLocaleString()}</p></article>
                  <article><h2>Members</h2><p className="big">{stats.members.active} active / {stats.members.total} total</p><p className="muted">{stats.members.renewals_due_30d} renewals due in 30d</p></article>
                  <article><h2>Visitors</h2><p className="big">{stats.visitors ? stats.visitors.unique_visitors.toLocaleString() : "—"}</p><p className="muted">unique ({stats.visitors?.period_days ?? 30}d) · {stats.visitors?.sessions ?? 0} sessions</p></article>
                  <article><h2>Advocacy &amp; media</h2><p className="big">{stats.petitions?.total_signatures ?? 0} signatures</p><p className="muted">{stats.petitions?.live ?? 0} live petition(s) · {stats.media?.total_plays ?? 0} media plays</p></article>
                  <article><h2>Funnels</h2><p>Membership paid: {stats.payments.membership_funnel.conversion_pct}%</p><p>Donations paid: {stats.payments.donation_funnel.conversion_pct}%</p></article>
                  <article><h2>Comms</h2><p className="big">{stats.content.subscribers_confirmed} subscribers</p><p className="muted">{stats.content.enquiries_new} new enquiries · {stats.shop.orders_paid} shop orders paid</p></article>
                </div>
                <div className="chart-grid">
                  <section className="chart-card"><div><h2>Membership mix</h2><p className="muted">Current member records by status</p></div>
                    <StatusChart values={stats.members.by_status} /></section>
                  <section className="chart-card"><div><h2>Engagement snapshot</h2><p className="muted">Signals across the website</p></div>
                    <div className="metric-bars">
                      {[["Visitors", stats.visitors?.unique_visitors ?? 0], ["Signatures", stats.petitions?.total_signatures ?? 0], ["Media plays", stats.media?.total_plays ?? 0], ["Paid orders", stats.shop.orders_paid]].map(([label, value]) => <div className="metric-bar" key={String(label)}><span>{label}</span><div><i style={{ width: `${Math.max(3, Math.min(100, Number(value) / Math.max(1, stats.visitors?.unique_visitors ?? 1) * 100))}%` }} /></div><b>{Number(value).toLocaleString()}</b></div>)}
                    </div>
                  </section>
                </div>
                {timeseries && (
                  <div className="chart-grid">
                    <section className="chart-card">
                      <h2>Cash-in trend (30 days)</h2>
                      <LineChart labels={timeseries.labels} values={timeseries.series.paid_ksh ?? []}
                                 label="Donations and payments received per day (KES)"
                                 format={(n) => `KES ${n.toLocaleString()}`} />
                    </section>
                    <section className="chart-card">
                      <h2>Traffic trend</h2>
                      <LineChart labels={timeseries.labels} values={timeseries.series.page_views ?? []}
                                 label="Page views per day" />
                      <p className="muted">
                        New members: {(timeseries.series.new_members ?? []).reduce((a, b) => a + b, 0)} ·
                        Petition signatures: {(timeseries.series.signatures ?? []).reduce((a, b) => a + b, 0)}
                      </p>
                    </section>
                    <section className="chart-card">
                      <h2>Raised by fund</h2>
                      <Donut segments={(stats.finance?.funds ?? []).map((f) => ({ label: f.title, value: f.raised_ksh }))} />
                    </section>
                  </div>
                )}
                </>
              ) : <p className="muted">Loading analytics…</p>}
              <h2>Upcoming events</h2>
              <GenericTable rows={(stats?.events.upcoming ?? []) as unknown as Row[]} cols={["title", "starts_at", "rsvps", "waitlisted", "capacity"]} />
            </>
          )}

          {section === "visitors" && (
            <>
              <h1>Visitors</h1>
              <p className="muted">First-party, consented tracking (30-day window in the dashboard cards below).</p>
              <div className="chart-grid">
                <section className="chart-card"><h2>Devices</h2>
                  <Donut segments={Object.entries(stats?.visitors?.devices ?? {}).map(([label, value]) => ({ label, value: Number(value) }))} /></section>
                <section className="chart-card"><h2>Busiest pages</h2>
                  <BarList items={(stats?.visitors?.top_pages ?? []).map((pg) => ({ label: pg.path, value: pg.n }))} /></section>
              </div>
              <h2>Top pages</h2>
              <GenericTable rows={(stats?.visitors?.top_pages ?? []) as unknown as Row[]} cols={["path", "n"]} />
              <h2>Funnel events</h2>
              <GenericTable rows={(stats?.visitors ? [stats.visitors.funnel] : []) as unknown as Row[]}
                cols={["page_views", "join_submit", "donate_submit", "petition_sign", "media_play"]} />
              <h2>Devices</h2>
              <GenericTable rows={(stats?.visitors ? [stats.visitors.devices] : []) as unknown as Row[]} cols={["mobile", "desktop", "bot"]} />
            </>
          )}

          {section === "payments" && (
            <>
              <h1>Donations &amp; payments</h1>
              <button className="btn small" onClick={() => void api.exportCsv("/api/payments/export/", "aik-payments.csv")}>Export payments CSV</button>
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Reference</th><th>Purpose</th><th>Fund</th><th>Amount</th><th>Name</th><th>Status</th><th>Receipt</th></tr></thead>
                <tbody>{payments.map((p) => (
                  <tr key={p.id}><td>{p.reference}</td><td>{p.purpose}</td><td>{cell((p as unknown as Row).fund)}</td><td>{p.amount_ksh}</td><td>{p.name}</td><td>{p.status}</td><td>{p.mpesa_receipt ?? "—"}</td></tr>
                ))}</tbody>
              </table></div>
            </>
          )}

          {section === "members" && (
            <>
              <h1>Members</h1>
              <div className="table-wrap"><table className="table">
                <thead><tr><th>ID</th><th>Ref</th><th>Name</th><th>Phone</th><th>Type</th><th>Status</th><th>Expiry</th></tr></thead>
                <tbody>{members.map((m) => (
                  <tr key={m.id}><td>{m.id}</td><td>{m.member_ref ?? "—"}</td><td>{m.full_name}</td><td>{m.phone}</td><td>{m.membership_type}</td><td>{m.status}</td><td>{m.expiry_date ?? "—"}</td></tr>
                ))}</tbody>
              </table></div>
              <form onSubmit={(ev) => { ev.preventDefault(); void act(`Member ${statusMemberId} updated`, () => api.updateMember(Number(statusMemberId), { status: statusValue, membership_type: memberType, ...(memberExpiry ? { expiry_date: memberExpiry } : {}) })); }} className="form-card">
                <h3>Update member status</h3>
                <label>Member ID <input type="number" value={statusMemberId} onChange={(ev) => setStatusMemberId(ev.target.value)} required /></label>
                <label>Status
                  <select value={statusValue} onChange={(ev) => setStatusValue(ev.target.value)}>
                    <option value="active">active</option><option value="suspended">suspended</option><option value="expired">expired</option>
                  </select>
                </label>
                <label>Membership type
                  <select value={memberType} onChange={(ev) => setMemberType(ev.target.value)}>
                    <option value="individual">Individual</option><option value="student">Student</option>
                  </select>
                </label>
                <label>Expiry date (blank = unchanged)
                  <input type="date" value={memberExpiry} onChange={(ev) => setMemberExpiry(ev.target.value)} />
                </label>
                <button type="submit" className="btn">Update member</button>
              </form>
            </>
          )}

          {section === "funds" && (
            <>
              <h1>Funds &amp; sponsorship cases</h1>
              <GenericTable rows={funds as unknown as Row[]} cols={["slug", "title", "goal_ksh", "raised_ksh", "spent_ksh", "progress_pct", "is_active"]} />
              <form onSubmit={(ev) => { ev.preventDefault(); void act("Fund created", () => api.createFund({ ...fundForm, goal_ksh: fundForm.goal_ksh ? Number(fundForm.goal_ksh) : null, is_active: true })); }} className="form-card">
                <h3>New fund / appeal</h3>
                <label>Title<input value={fundForm.title} onChange={f.fund("title")} required /></label>
                <label>Slug<input value={fundForm.slug} onChange={f.fund("slug")} required placeholder="e.g. emergency-relief" /></label>
                <label>Description<textarea value={fundForm.description} onChange={f.fund("description")} /></label>
                <label>Goal (KES, blank = open-ended)<input type="number" value={fundForm.goal_ksh} onChange={f.fund("goal_ksh")} /></label>
                <button type="submit" className="btn primary">Create fund</button>
              </form>
            </>
          )}

          {section === "expenses" && (
            <>
              <h1>Expenses</h1>
              <button className="btn small" onClick={() => void api.exportCsv("/api/payments/expenses/export/", "aik-expenses.csv")}>Export expenses CSV</button>
              <form onSubmit={(ev) => { ev.preventDefault(); void act("Expense recorded (draft)", () => api.createExpense({ ...expenseForm, fund: expenseForm.fund ? Number(expenseForm.fund) : null, amount_ksh: Number(expenseForm.amount_ksh) })); }} className="form-card">
                <h3>Record expense</h3>
                <label>Fund<select value={expenseForm.fund} onChange={(e) => setExpenseForm({ ...expenseForm, fund: e.target.value })}>
                  <option value="">General / no fund</option>
                  {funds.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                </select></label>
                <label>Title<input value={expenseForm.title} onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })} required /></label>
                <label>Category<select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}>
                  {["operations", "events", "media", "legal", "welfare", "travel", "equipment", "other"].map((c) => <option key={c}>{c}</option>)}
                </select></label>
                <label>Amount (KES)<input type="number" required value={expenseForm.amount_ksh} onChange={(e) => setExpenseForm({ ...expenseForm, amount_ksh: e.target.value })} /></label>
                <label>Payee<input value={expenseForm.payee} onChange={(e) => setExpenseForm({ ...expenseForm, payee: e.target.value })} required /></label>
                <label>Date<input type="date" required value={expenseForm.expense_date} onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })} /></label>
                <label>Receipt ref<input value={expenseForm.receipt_ref} onChange={(e) => setExpenseForm({ ...expenseForm, receipt_ref: e.target.value })} /></label>
                <button type="submit" className="btn primary">Record expense</button>
              </form>
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Title</th><th>Category</th><th>Amount</th><th>Payee</th><th>Status</th><th></th></tr></thead>
                <tbody>{expenses.map((e) => (
                  <tr key={String(e.id)}><td>{cell(e.title)}</td><td>{cell(e.category)}</td><td>{cell(e.amount_ksh)}</td><td>{cell(e.payee)}</td><td>{cell(e.status)}</td>
                    <td>{e.status === "draft" && (<>
                      <button className="btn small" onClick={() => void act("Expense verified", () => api.verifyExpense(Number(e.id)))}>Verify</button>{" "}
                      <button className="btn small" onClick={() => void act("Expense rejected", () => api.rejectExpense(Number(e.id)))}>Reject</button>
                    </>)}</td></tr>
                ))}</tbody>
              </table></div>
            </>
          )}

          {section === "pledges" && (
            <>
              <h1>Pledges</h1>
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Donor</th><th>Kind</th><th>What</th><th>Phone</th><th>Status</th><th></th></tr></thead>
                <tbody>{pledges.map((pl) => (
                  <tr key={String(pl.id)}><td>{cell(pl.donor_name)}</td><td>{cell(pl.kind)}</td><td>{cell(pl.description)}</td><td>{cell(pl.phone)}</td><td>{cell(pl.status)}</td>
                    <td><button className="btn small" onClick={() => void act("Pledge contacted", () => api.updatePledgeStatus(Number(pl.id), "contacted"))}>Contacted</button>{" "}
                    <button className="btn small" onClick={() => void act("Pledge fulfilled", () => api.updatePledgeStatus(Number(pl.id), "fulfilled"))}>Fulfilled</button></td></tr>
                ))}</tbody>
              </table></div>
            </>
          )}

          {section === "petitions" && (
            <>
              <h1>Petitions</h1>
              <form onSubmit={(ev) => { ev.preventDefault(); void act("Petition created (draft)", () => api.createPetition({ ...petitionForm, goal_count: Number(petitionForm.goal_count), status: "draft" })); }} className="form-card">
                <h3>New petition</h3>
                <label>Title<input value={petitionForm.title} onChange={(e) => setPetitionForm({ ...petitionForm, title: e.target.value })} required /></label>
                <label>Slug<input value={petitionForm.slug} onChange={(e) => setPetitionForm({ ...petitionForm, slug: e.target.value })} required /></label>
                <label>Summary<textarea value={petitionForm.summary} onChange={(e) => setPetitionForm({ ...petitionForm, summary: e.target.value })} required /></label>
                <label>The ask<textarea value={petitionForm.the_ask} onChange={(e) => setPetitionForm({ ...petitionForm, the_ask: e.target.value })} required /></label>
                <label>Target authority<input value={petitionForm.target_authority} onChange={(e) => setPetitionForm({ ...petitionForm, target_authority: e.target.value })} required /></label>
                <label>Signature goal<input type="number" value={petitionForm.goal_count} onChange={(e) => setPetitionForm({ ...petitionForm, goal_count: e.target.value })} /></label>
                <button type="submit" className="btn primary">Create petition (draft)</button>
              </form>

              <form onSubmit={(ev) => {
                ev.preventDefault();
                const fd = new FormData();
                fd.append("title", attachForm.title);
                fd.append("kind", attachForm.kind);
                fd.append("external_url", attachForm.external_url);
                if (attachFile) fd.append("file", attachFile);
                void act("Petition attachment added", () => api.uploadPetitionAttachment(attachForm.slug, fd));
              }} className="form-card">
                <h3>Add supporting file / link to a petition</h3>
                <label>Petition
                  <select value={attachForm.slug} onChange={(e) => setAttachForm({ ...attachForm, slug: e.target.value })} required>
                    <option value="">Select petition…</option>
                    {petitions.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}
                  </select>
                </label>
                <label>Title<input value={attachForm.title} onChange={(e) => setAttachForm({ ...attachForm, title: e.target.value })} required placeholder="e.g. Legal brief, press statement, evidence video" /></label>
                <label>Kind
                  <select value={attachForm.kind} onChange={(e) => setAttachForm({ ...attachForm, kind: e.target.value })}>
                    {["document", "audio", "video", "image", "blog", "link"].map((k) => <option key={k}>{k}</option>)}
                  </select>
                </label>
                <label>External URL (blog/video/link)<input value={attachForm.external_url} onChange={(e) => setAttachForm({ ...attachForm, external_url: e.target.value })} placeholder="https://…" /></label>
                <label>Or upload file<input type="file" onChange={(e) => setAttachFile(e.target.files?.[0] ?? null)} /></label>
                <button type="submit" className="btn primary">Add attachment</button>
              </form>

              <GenericTable rows={petitions as unknown as Row[]} cols={["slug", "title", "status", "signature_count", "goal_count"]} />
              <p>{petitions.filter((p) => p.status !== "live").map((p) => (
                <span key={p.slug} style={{ marginRight: ".5rem" }}>
                  <button className="btn small" onClick={() => void act(`Petition ${p.slug} published`, () => api.updatePetition(p.slug, { status: "live" }))}>Publish {p.slug}</button>
                </span>
              ))}</p>
              <h2>Signatures (masked)</h2>
              <GenericTable rows={signatures} cols={["full_name", "id_last4", "county", "phone_verified", "status", "created_at"]} />
            </>
          )}

          {section === "media" && (
            <>
              <h1>Media library</h1>
              <form onSubmit={(ev) => {
                ev.preventDefault();
                const fd = new FormData();
                Object.entries(mediaForm).forEach(([k, v]) => fd.append(k, v));
                fd.append("origin", "created");
                fd.append("is_published", "true");
                if (mediaFile) fd.append("file", mediaFile);
                void act("Media item created", () => api.createMedia(fd));
              }} className="form-card">
                <h3>Add media (link/embed or upload)</h3>
                <label>Title<input value={mediaForm.title} onChange={(e) => setMediaForm({ ...mediaForm, title: e.target.value })} required /></label>
                <label>Slug<input value={mediaForm.slug} onChange={(e) => setMediaForm({ ...mediaForm, slug: e.target.value })} required /></label>
                <label>Creator<input value={mediaForm.creator} onChange={(e) => setMediaForm({ ...mediaForm, creator: e.target.value })} /></label>
                <label>Kind<select value={mediaForm.kind} onChange={(e) => setMediaForm({ ...mediaForm, kind: e.target.value })}>
                  {["book", "podcast", "playlist", "masterclass", "course", "conference_recording", "programme", "article", "video", "audio", "document"].map((k) => <option key={k}>{k}</option>)}
                </select></label>
                <label>External URL<input value={mediaForm.external_url} onChange={(e) => setMediaForm({ ...mediaForm, external_url: e.target.value })} /></label>
                <label>Embed URL<input value={mediaForm.embed_url} onChange={(e) => setMediaForm({ ...mediaForm, embed_url: e.target.value })} /></label>
                <label>Or upload a file<input type="file" onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)} /></label>
                <label>Access<select value={mediaForm.access} onChange={(e) => setMediaForm({ ...mediaForm, access: e.target.value })}>
                  <option value="public">Public</option><option value="members">Members only</option>
                </select></label>
                <button type="submit" className="btn primary">Add to library</button>
              </form>
              <GenericTable rows={mediaItems as unknown as Row[]} cols={["slug", "kind", "origin", "access", "plays_count"]} />
            </>
          )}

          {section === "content" && (
            <>
              <h1>Articles &amp; blog — editor</h1>
              <p className="muted">Write, upload a cover image or attachment, preview, then save as draft or publish. Publishing notifies matching subscribers automatically.</p>
              <ArticleEditor key={editingArticle?.id ?? "new"} initial={editingArticle} onSaved={() => void load()} onDone={() => setEditingArticle(null)} />
              <h2>All articles</h2>
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Title</th><th>Slug</th><th>Category</th><th>Published</th><th></th></tr></thead>
                <tbody>{articles.map((a) => (
                  <tr key={a.id}><td>{a.title}</td><td>{a.slug}</td><td>{a.category}</td><td>{a.is_published ? "live" : "draft"}</td>
                    <td><button className="btn small" onClick={() => setEditingArticle(a)}>Edit</button></td></tr>
                ))}</tbody>
              </table></div>
            </>
          )}

          {section === "events" && (
            <>
              <h1>Events &amp; RSVPs</h1>
              <div className="card-grid">
                {eventsList.filter((e) => e.is_template).map((e) => (
                  <article key={String(e.slug)}>
                    <h2>{cell(e.title)}</h2>
                    <p className="muted">{e.recurrence === "weekly" ? "Weekly" : "Fortnightly"} · next {cell(e.next_occurrence_at)} · edition {cell(e.current_tracking_id)}</p>
                    <p>{cell(e.confirmed_count)} confirmed · {cell(e.waitlisted_count)} waitlisted</p>
                  </article>
                ))}
              </div>
              <button className="btn small" onClick={() => void act("Recurring meetings rolled forward", () => api.refreshRecurring())}>Refresh recurring meetings</button>{" "}
                            <button className="btn small" onClick={() => void api.exportCsv("/api/events/attendees/export/", "aik-attendees.csv")}>Export attendees CSV</button>
              <GenericTable rows={attendees} cols={["name", "event_title", "ticket_code", "status", "checked_in"]} />
            </>
          )}

          {section === "shop" && (
            <>
              <h1>Shop orders</h1>
              <GenericTable rows={orders} cols={["reference", "product", "quantity", "amount_ksh", "status", "created_at"]} />
            </>
          )}

          {section === "enquiries" && (
            <>
              <h1>Inbox</h1>
              <p className="muted">Website form submissions and inbound mailbox messages are tracked separately.</p>
              <div className="inbox-tabs" role="tablist" aria-label="Inbox source">
                <button className={queryTab === "website" ? "active" : ""} onClick={() => setQueryTab("website")}>Website queries <span>{enquiries.filter((e) => e.status === "new").length}</span></button>
                <button className={queryTab === "email" ? "active" : ""} onClick={() => setQueryTab("email")}>Email <span>{inboundEmails.filter((e) => e.status === "new").length}</span></button>
              </div>
              {queryTab === "website" ? <GenericTable rows={enquiries} cols={["type", "name", "email", "phone", "subject", "message", "status", "created_at"]} /> : <div className="mail-list">
                {inboundEmails.length ? inboundEmails.map((mail) => <article className="mail-card" key={String(mail.id)}>
                  <div className="mail-card-head"><div><strong>{cell(mail.sender_name || mail.sender)}</strong><span>{cell(mail.sender)}</span></div><time>{cell(mail.received_at)}</time></div>
                  <h3>{cell(mail.subject || "(no subject)")}</h3><p>{cell(mail.body)}</p>
                  <button className="btn small" onClick={() => void act("Email updated", () => api.updateInboundEmail(Number(mail.id), mail.status === "handled" ? "new" : "handled"))}>{mail.status === "handled" ? "Reopen" : "Mark handled"}</button>
                </article>) : <div className="form-card"><h3>No inbound email messages yet</h3><p>Configure your mail provider to forward messages to <code>/api/content/email-ingest/</code> with the <code>X-AIK-Inbound-Secret</code> header. Duplicate provider message IDs are safely ignored.</p></div>}
              </div>}
            </>
          )}

          {section === "notifications" && (
            <>
              <h1>Notification outbox</h1>
              <GenericTable rows={notifications} cols={["channel", "recipient", "subject", "status", "related_ref", "created_at"]} />
            </>
          )}

          {section === "staff" && (
            <>
              <h1>Staff &amp; roles</h1>
              <p className="muted">Invite staff by email and assign least-privilege roles. Only AIK Super Admins can manage access.</p>
              <form className="form-card staff-invite-form" onSubmit={(ev) => { ev.preventDefault(); void act("Staff invitation sent", async () => { await api.inviteStaff(inviteEmail, inviteRole); setInviteEmail(""); }); }}>
                <h2>Invite a teammate</h2><div className="editor-row">
                  <label>Work email<input type="email" value={inviteEmail} onChange={(ev) => setInviteEmail(ev.target.value)} required /></label>
                  <label>Role<select value={inviteRole} onChange={(ev) => setInviteRole(ev.target.value)}>{staffRoles.map((role) => <option key={role}>{role}</option>)}</select></label>
                </div><button className="btn primary">Send secure invitation</button>
              </form>
              <h2>Current staff</h2>
              {staffUsers.length ? <div className="staff-directory">{staffUsers.map((person) => <article key={String(person.id)} className="staff-person">
                <div className="staff-person-avatar">{String(person.name || person.username || "S").slice(0, 1).toUpperCase()}</div>
                <div className="staff-person-info"><strong>{cell(person.name || person.username)}</strong><span>{cell(person.email)}</span><small>{person.active ? "Active" : "Access paused"}</small></div>
                <label>Role<select value={String((person.roles as string[] | undefined)?.[0] ?? "")} onChange={(ev) => void act("Staff role updated", () => api.updateStaff({ id: person.id, role: ev.target.value }))}>{staffRoles.map((role) => <option key={role}>{role}</option>)}</select></label>
                <button className="btn small" onClick={() => void act(person.active ? "Staff access paused" : "Staff access restored", () => api.updateStaff({ id: person.id, active: !person.active }))}>{person.active ? "Pause access" : "Restore access"}</button>
              </article>)}</div> : <div className="form-card"><p>Staff directory is only visible to AIK Super Admins.</p></div>}
              <h2>Invitations</h2><GenericTable rows={staffInvites} cols={["email", "role", "expires_at", "accepted_at"]} />
            </>
          )}

          {section === "security" && (
            <>
              <h1>Security &amp; sign-in</h1>
              <div className="security-grid">
                <article className="security-card"><span className="security-mark">✉</span><h2>Email one-time codes</h2><p>Every password and Google sign-in is verified with an emailed one-time code until an authenticator is enabled.</p><strong className="security-enabled">{securityState?.email_verified ? "Email available" : "Add an email address to your staff account"}</strong></article>
                <article className="security-card"><span className="security-mark">◈</span><h2>Authenticator app</h2><p>Use a TOTP authenticator (such as Google Authenticator, 1Password or Microsoft Authenticator) as your second factor.</p>
                  <strong className={securityState?.totp_enabled ? "security-enabled" : "security-disabled"}>{securityState?.totp_enabled ? "Two-step verification enabled" : "Not enabled"}</strong>
                  {!securityState?.totp_enabled ? <>
                    {!totpSecret ? <button className="btn primary" onClick={() => void api.staffSecurity({ action: "setup" }).then((res) => setTotpSecret(String(res.secret))).catch((err) => setError(err.message))}>Set up authenticator</button> : <div className="totp-setup"><p>Enter this key manually in your authenticator app:</p><code>{totpSecret}</code><label>6-digit code<input inputMode="numeric" maxLength={6} value={totpCode} onChange={(ev) => setTotpCode(ev.target.value.replace(/\D/g, ""))} /></label><button className="btn primary" onClick={() => void api.staffSecurity({ action: "confirm", code: totpCode }).then((res) => { setSecurityState(res); setBackupCodes(Array.isArray(res.backup_codes) ? (res.backup_codes as string[]) : []); setTotpSecret(""); setTotpCode(""); }).catch((err) => setError(err.message))}>Verify and enable</button></div>}
                  </> : <div className="totp-setup"><label>Current authenticator code<input inputMode="numeric" maxLength={6} value={totpCode} onChange={(ev) => setTotpCode(ev.target.value.replace(/\D/g, ""))} /></label><button className="btn" onClick={() => void api.staffSecurity({ action: "disable", code: totpCode }).then((res) => { setSecurityState(res); setTotpCode(""); }).catch((err) => setError(err.message))}>Turn off authenticator</button></div>}
                </article>
                {backupCodes.length > 0 && (
                  <article className="security-card">
                    <h2>Save your backup codes</h2>
                    <p>Each code works once if you lose your authenticator. Store them somewhere safe — they won&apos;t be shown again.</p>
                    <code className="backup-codes">{backupCodes.join("  ")}</code>
                    <button className="btn small" onClick={() => setBackupCodes([])}>I&apos;ve saved them</button>
                  </article>
                )}
                <article className="security-card"><span className="security-mark">G</span><h2>Google sign-in</h2><p>Google sign-in is restricted to verified Google accounts matching an existing AIK staff email. A second factor is still required.</p><strong className={providers?.google_oauth_configured ? "security-enabled" : "security-disabled"}>{providers?.google_oauth_configured ? "Google OAuth configured" : "Requires GOOGLE_OAUTH_CLIENT_ID on the API and VITE_GOOGLE_CLIENT_ID on the web app"}</strong></article>
              </div>
            </>
          )}

          {section === "settings" && (
            <>
              <h1>Settings &amp; providers</h1>
              <GenericTable rows={providers ? [providers] : []} cols={["email_backend", "default_from_email", "sms_provider", "sms_sender_id", "sms_available"]} />
              <section className="form-card">
                <h3>Quick links &amp; operations</h3>
                <ul>
                  <li><a href="/api/docs/" target="_blank" rel="noreferrer">API documentation (Swagger)</a></li>
                  <li><a href="https://www.atheistsinkenya.org/wp-admin/" target="_blank" rel="noreferrer">Legacy WordPress admin (while migrating)</a></li>
                  <li>Seed data: <code>docker compose exec api python manage.py seed_roles</code> · <code>seed_funds</code></li>
                  <li>Jobs: <code>send_event_reminders</code> (hourly), <code>send_renewal_reminders</code> (daily), <code>weekly_digest</code>, <code>monthly_report</code>, <code>generate_recurring_events</code></li>
                </ul>
              </section>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
