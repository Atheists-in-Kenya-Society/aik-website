import { useCallback, useEffect, useState } from "react";

import { api, getToken, setToken } from "../api/client";
import type {
  AdminMember,
  AdminPayment,
  AnalyticsDashboard,
  Fund,
  MediaItem,
  Petition,
} from "../api/types";

type Row = Record<string, unknown>;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

function GenericTable({ title, rows, cols }: { title: string; rows: Row[]; cols: string[] }) {
  return (
    <>
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="muted">No records yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map((c) => (
                  <td key={c}>{cell(r[c])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

/**
 * Unified staff side (Phase 3 complete + finance/tracking/petitions/media):
 * every service AIK operates — visitors, donations & funds, expenses,
 * members, events, petitions, content, media library, shop, enquiries,
 * notifications — manageable from this one workspace. Staff token required;
 * role restrictions are enforced server-side per endpoint.
 */
export default function Admin() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
    ]);
  }, []);

  useEffect(() => {
    if (loggedIn) void load();
  }, [loggedIn, load]);

  async function login(ev: React.FormEvent) {
    ev.preventDefault();
    setError("");
    try {
      await api.login(username, password);
      setLoggedIn(true);
    } catch {
      setError("Login failed — check username/password (staff accounts only).");
    }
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

  const [fundForm, setFundForm] = useState({ title: "", slug: "", description: "", goal_ksh: "" });
  const [expenseForm, setExpenseForm] = useState({
    fund: "", title: "", category: "operations", amount_ksh: "", payee: "",
    expense_date: "", method: "mpesa", receipt_ref: "",
  });
  const [petitionForm, setPetitionForm] = useState({
    title: "", slug: "", summary: "", the_ask: "", target_authority: "", goal_count: "1000",
  });
  const [mediaForm, setMediaForm] = useState({
    title: "", slug: "", kind: "video", origin: "created", creator: "",
    external_url: "", embed_url: "", access: "public",
  });
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [articleForm, setArticleForm] = useState({
    title: "", slug: "", category: "blog", body: "", is_published: true,
  });

  if (!loggedIn) {
    return (
      <main className="narrow">
        <h1>Staff sign-in</h1>
        <p>One workspace for website management: visitors, donations, expenses, content, petitions, media and every other service.</p>
        <form onSubmit={login} className="form-card">
          <label>
            Username
            <input value={username} onChange={(ev) => setUsername(ev.target.value)} required autoComplete="username" />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(ev) => setPassword(ev.target.value)} required autoComplete="current-password" />
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn primary">Sign in</button>
        </form>
      </main>
    );
  }

  return (
    <main>
      <h1>AIK staff dashboard</h1>
      <p className="cta-row">
        <button className="btn" onClick={() => void load()}>Refresh</button>
        <button className="btn" onClick={() => void api.exportCsv("/api/payments/export/", "aik-payments.csv")}>Payments CSV</button>
        <button className="btn" onClick={() => void api.exportCsv("/api/payments/expenses/export/", "aik-expenses.csv")}>Expenses CSV</button>
        <button className="btn" onClick={() => void api.exportCsv("/api/memberships/export/", "aik-members.csv")}>Members CSV</button>
        <button className="btn" onClick={() => void api.exportCsv("/api/events/attendees/export/", "aik-attendees.csv")}>Attendees CSV</button>
        <button className="btn" onClick={() => void api.exportCsv("/api/petitions/signatures/export/", "aik-signatures-masked.csv")}>Signatures (masked) CSV</button>
        <button className="btn" onClick={() => { setToken(null); setLoggedIn(false); }}>Sign out</button>
      </p>
      {error && <p className="error">{error}</p>}
      {notice && <p className="status">{notice}</p>}

      {stats && (
        <section className="card-grid">
          <article>
            <h2>Money in (paid)</h2>
            <p className="big">KES {stats.payments.paid_total_ksh.toLocaleString()}</p>
            <p className="muted">
              Last {stats.payments.period_days}d: KES {stats.payments.paid_last_30d_ksh.toLocaleString()} ·{" "}
              {stats.payments.pending} pending
              {stats.finance ? ` · verified spent KES ${stats.finance.expenses_verified_ksh.toLocaleString()}` : ""}
            </p>
          </article>
          <article>
            <h2>Members</h2>
            <p className="big">{stats.members.active} active / {stats.members.total} total</p>
            <p className="muted">{stats.members.renewals_due_30d} renewals due in 30d</p>
          </article>
          <article>
            <h2>Visitors</h2>
            <p className="big">{stats.visitors ? stats.visitors.unique_visitors.toLocaleString() : "—"}</p>
            <p className="muted">
              unique ({stats.visitors?.period_days ?? 30}d) · {stats.visitors?.sessions ?? 0} sessions ·{" "}
              {stats.visitors?.events ?? 0} events tracked
            </p>
          </article>
          <article>
            <h2>Advocacy &amp; media</h2>
            <p className="big">{stats.petitions?.total_signatures ?? 0} signatures</p>
            <p className="muted">
              {stats.petitions?.live ?? 0} live petition(s) · {stats.media?.published_items ?? 0} media items ·{" "}
              {stats.media?.total_plays ?? 0} plays
            </p>
          </article>
          <article>
            <h2>Funnels</h2>
            <p>Membership paid: {stats.payments.membership_funnel.conversion_pct}%</p>
            <p>Donations paid: {stats.payments.donation_funnel.conversion_pct}%</p>
            <p className="muted">
              {stats.finance?.pledges_new ?? 0} new pledges · {stats.finance?.expenses_pending_verification ?? 0} expenses awaiting verification
            </p>
          </article>
          <article>
            <h2>Comms</h2>
            <p className="big">{stats.content.subscribers_confirmed} subscribers</p>
            <p className="muted">{stats.content.enquiries_new} new enquiries · {stats.shop.orders_paid} shop orders paid</p>
          </article>
        </section>
      )}

      <section className="form-card">
        <h2>Visitors — top pages</h2>
        <GenericTable title="" rows={(stats?.visitors?.top_pages ?? []) as unknown as Row[]} cols={["path", "n"]} />
      </section>

      <h2>Recent payments</h2>
      <table className="table">
        <thead><tr><th>Reference</th><th>Purpose</th><th>Fund</th><th>Amount</th><th>Name</th><th>Status</th><th>Receipt</th></tr></thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p.id}>
              <td>{p.reference}</td><td>{p.purpose}</td><td>{cell((p as unknown as Row).fund)}</td>
              <td>{p.amount_ksh}</td><td>{p.name}</td><td>{p.status}</td><td>{p.mpesa_receipt ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Members</h2>
      <table className="table">
        <thead><tr><th>ID</th><th>Ref</th><th>Name</th><th>Phone</th><th>Type</th><th>Status</th><th>Expiry</th></tr></thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id}><td>{m.id}</td><td>{m.member_ref ?? "—"}</td><td>{m.full_name}</td><td>{m.phone}</td><td>{m.membership_type}</td><td>{m.status}</td><td>{m.expiry_date ?? "—"}</td></tr>
          ))}
        </tbody>
      </table>
      <form onSubmit={(ev) => { ev.preventDefault(); void act(`Member ${statusMemberId} → ${statusValue}`, () => api.updateMemberStatus(Number(statusMemberId), statusValue)); }} className="form-card">
        <h3>Update member status</h3>
        <label>Member ID <input type="number" value={statusMemberId} onChange={(ev) => setStatusMemberId(ev.target.value)} required /></label>
        <label>Status
          <select value={statusValue} onChange={(ev) => setStatusValue(ev.target.value)}>
            <option value="active">active</option><option value="suspended">suspended</option><option value="expired">expired</option>
          </select>
        </label>
        <button type="submit" className="btn">Update</button>
      </form>

      <h2>Donation funds</h2>
      <GenericTable title="" rows={funds as unknown as Row[]} cols={["slug", "title", "goal_ksh", "raised_ksh", "spent_ksh", "progress_pct"]} />
      <form onSubmit={(ev) => { ev.preventDefault(); void act("Fund created", () => api.createFund({ ...fundForm, goal_ksh: fundForm.goal_ksh ? Number(fundForm.goal_ksh) : null, is_active: true })); }} className="form-card">
        <h3>New fund / appeal</h3>
        <label>Title<input value={fundForm.title} onChange={(e) => setFundForm({ ...fundForm, title: e.target.value })} required /></label>
        <label>Slug<input value={fundForm.slug} onChange={(e) => setFundForm({ ...fundForm, slug: e.target.value })} required placeholder="e.g. emergency-relief" /></label>
        <label>Description<textarea value={fundForm.description} onChange={(e) => setFundForm({ ...fundForm, description: e.target.value })} /></label>
        <label>Goal (KES, blank = open-ended)<input type="number" value={fundForm.goal_ksh} onChange={(e) => setFundForm({ ...fundForm, goal_ksh: e.target.value })} /></label>
        <button type="submit" className="btn primary">Create fund</button>
      </form>

      <h2>Expenses</h2>
      <form onSubmit={(ev) => { ev.preventDefault(); void act("Expense recorded (draft)", () => api.createExpense({ ...expenseForm, fund: expenseForm.fund ? Number(expenseForm.fund) : null, amount_ksh: Number(expenseForm.amount_ksh) })); }} className="form-card">
        <h3>Record expense</h3>
        <label>Fund
          <select value={expenseForm.fund} onChange={(e) => setExpenseForm({ ...expenseForm, fund: e.target.value })}>
            <option value="">General / no fund</option>
            {funds.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
          </select>
        </label>
        <label>Title<input value={expenseForm.title} onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })} required /></label>
        <label>Category
          <select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}>
            {["operations", "events", "media", "legal", "welfare", "travel", "equipment", "other"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Amount (KES)<input type="number" required value={expenseForm.amount_ksh} onChange={(e) => setExpenseForm({ ...expenseForm, amount_ksh: e.target.value })} /></label>
        <label>Payee<input value={expenseForm.payee} onChange={(e) => setExpenseForm({ ...expenseForm, payee: e.target.value })} required /></label>
        <label>Date<input type="date" required value={expenseForm.expense_date} onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })} /></label>
        <label>Receipt ref<input value={expenseForm.receipt_ref} onChange={(e) => setExpenseForm({ ...expenseForm, receipt_ref: e.target.value })} /></label>
        <button type="submit" className="btn primary">Record expense</button>
      </form>
      <table className="table">
        <thead><tr><th>Title</th><th>Category</th><th>Amount</th><th>Payee</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {expenses.map((e) => (
            <tr key={String(e.id)}>
              <td>{cell(e.title)}</td><td>{cell(e.category)}</td><td>{cell(e.amount_ksh)}</td><td>{cell(e.payee)}</td><td>{cell(e.status)}</td>
              <td>
                {e.status === "draft" && (
                  <>
                    <button className="btn small" onClick={() => void act("Expense verified", () => api.verifyExpense(Number(e.id)))}>Verify</button>{" "}
                    <button className="btn small" onClick={() => void act("Expense rejected", () => api.rejectExpense(Number(e.id)))}>Reject</button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Pledges (books, items, time, money)</h2>
      <table className="table">
        <thead><tr><th>Donor</th><th>Kind</th><th>What</th><th>Phone</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {pledges.map((pl) => (
            <tr key={String(pl.id)}>
              <td>{cell(pl.donor_name)}</td><td>{cell(pl.kind)}</td><td>{cell(pl.description)}</td><td>{cell(pl.phone)}</td><td>{cell(pl.status)}</td>
              <td>
                <button className="btn small" onClick={() => void act("Pledge contacted", () => api.updatePledgeStatus(Number(pl.id), "contacted"))}>Contacted</button>{" "}
                <button className="btn small" onClick={() => void act("Pledge fulfilled", () => api.updatePledgeStatus(Number(pl.id), "fulfilled"))}>Fulfilled</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Petitions</h2>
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
      <GenericTable title="" rows={petitions as unknown as Row[]} cols={["slug", "title", "status", "signature_count", "goal_count"]} />
      <p>
        {petitions.filter((p) => p.status !== "live").map((p) => (
          <span key={p.slug} style={{ marginRight: ".5rem" }}>
            <button className="btn small" onClick={() => void act(`Petition ${p.slug} published`, () => api.updatePetition(p.slug, { status: "live" }))}>
              Publish {p.slug}
            </button>
          </span>
        ))}
      </p>
      <GenericTable title="Signatures (masked — ID shown as last-4 only)" rows={signatures} cols={["full_name", "id_last4", "county", "phone_verified", "status", "created_at"]} />

      <h2>Media library</h2>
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
        <label>Kind
          <select value={mediaForm.kind} onChange={(e) => setMediaForm({ ...mediaForm, kind: e.target.value })}>
            {["book", "podcast", "playlist", "masterclass", "course", "conference_recording", "programme", "article", "video", "audio", "document"].map((k) => <option key={k}>{k}</option>)}
          </select>
        </label>
        <label>External URL (YouTube/Spotify/publisher)<input value={mediaForm.external_url} onChange={(e) => setMediaForm({ ...mediaForm, external_url: e.target.value })} /></label>
        <label>Embed URL<input value={mediaForm.embed_url} onChange={(e) => setMediaForm({ ...mediaForm, embed_url: e.target.value })} /></label>
        <label>Or upload a file<input type="file" onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)} /></label>
        <label>Access
          <select value={mediaForm.access} onChange={(e) => setMediaForm({ ...mediaForm, access: e.target.value })}>
            <option value="public">Public</option><option value="members">Members only</option>
          </select>
        </label>
        <button type="submit" className="btn primary">Add to library</button>
      </form>
      <GenericTable title="" rows={mediaItems as unknown as Row[]} cols={["slug", "kind", "origin", "access", "plays_count"]} />

      <h2>Publish an article / statement</h2>
      <form onSubmit={(ev) => { ev.preventDefault(); void act("Article published — subscribers notified", () => api.createArticle(articleForm)); }} className="form-card">
        <label>Title<input value={articleForm.title} onChange={(e) => setArticleForm({ ...articleForm, title: e.target.value })} required /></label>
        <label>Slug<input value={articleForm.slug} onChange={(e) => setArticleForm({ ...articleForm, slug: e.target.value })} required /></label>
        <label>Category / topic<input value={articleForm.category} onChange={(e) => setArticleForm({ ...articleForm, category: e.target.value })} required /></label>
        <label>Body<textarea rows={5} value={articleForm.body} onChange={(e) => setArticleForm({ ...articleForm, body: e.target.value })} required /></label>
        <label className="check">
          <input type="checkbox" checked={articleForm.is_published} onChange={(e) => setArticleForm({ ...articleForm, is_published: e.target.checked })} />
          Publish now (notifies matching subscribers)
        </label>
        <button type="submit" className="btn primary">Publish</button>
      </form>

      <GenericTable title="Event attendees" rows={attendees} cols={["name", "event_title", "ticket_code", "status", "checked_in"]} />
      <GenericTable title="Newsletter subscribers" rows={subscribers} cols={["email", "status", "sms_opt_in", "created_at"]} />
      <GenericTable title="Enquiries & volunteers" rows={enquiries} cols={["type", "name", "email", "subject", "status", "created_at"]} />
      <GenericTable title="Notification outbox" rows={notifications} cols={["channel", "recipient", "status", "related_ref", "created_at"]} />
      {stats && (
        <GenericTable title="Upcoming events" rows={stats.events.upcoming as unknown as Row[]} cols={["title", "starts_at", "rsvps", "waitlisted", "capacity"]} />
      )}
    </main>
  );
}
