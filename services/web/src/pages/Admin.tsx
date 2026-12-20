import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import QRCodeSVG from "react-qr-code";

import ArticleEditor from "../components/ArticleEditor";
import PasswordField, { PasswordStrength } from "../components/PasswordField";
import { BarList, Donut, LineChart } from "../components/Charts";
import TotpSetup from "../components/TotpSetup";
import DataTable from "../components/DataTable";
import MediaUploader from "../components/MediaUploader";
import Wizard from "../components/Wizard";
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
  | "enquiries" | "notifications" | "staff" | "security" | "settings" | "chat" | "pages" | "profile";

const SECTIONS: { id: SectionId; label: string; icon?: string }[] = [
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
  { id: "chat", label: "Team Chat", icon: "chat" },
  { id: "pages", label: "Pages & Hero" },
  { id: "profile", label: "My Profile" },
];

const SECTION_GROUPS: { title: string; ids: SectionId[] }[] = [
  { title: "Overview", ids: ["overview"] },
  { title: "Audience & money", ids: ["visitors", "payments", "funds", "expenses", "pledges", "members"] },
  { title: "Engage", ids: ["events", "petitions", "chat"] },
  { title: "Content", ids: ["media", "content", "pages", "shop"] },
  { title: "Operations", ids: ["enquiries", "notifications"] },
  { title: "System", ids: ["staff", "security", "settings", "profile"] },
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
  chat: "M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z",
  pages: "M4 4h16v16H4z M4 9h16 M9 9v11",
  profile: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
};

function SectionIcon({ id }: { id: SectionId }) {
  return <svg className="staff-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[id]} /></svg>;
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

function GenericTable({ rows, cols }: { rows: Row[]; cols: string[] }) {
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [rows]);
  const pages = Math.max(1, Math.ceil(rows.length / 15));
  const safePage = Math.min(page, pages);
  const slice = rows.slice((safePage - 1) * 15, safePage * 15);
  if (!rows.length) return <p className="muted">No records yet.</p>;
  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>
            {slice.map((r, i) => (
              <tr key={i}>{cols.map((c) => <td key={c}>{cell(r[c])}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 15 && (
        <div className="data-table-pager">
          <button type="button" className="btn small" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>← Prev</button>
          <span>Page {safePage} of {pages} · {rows.length} rows</span>
          <button type="button" className="btn small" disabled={safePage >= pages} onClick={() => setPage(safePage + 1)}>Next →</button>
        </div>
      )}
    </>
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
  const [mustSetPassword, setMustSetPassword] = useState(false);
  const [newStaffPw, setNewStaffPw] = useState("");
  const [confirmStaffPw, setConfirmStaffPw] = useState("");
  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");
  const [resetStep, setResetStep] = useState<1 | 2 | 3>(1);
  const [resetMessage, setResetMessage] = useState("");
  const [inviteToken, setInviteToken] = useState(() => new URLSearchParams(window.location.search).get("invite") ?? "");
  const [invitePassword, setInvitePassword] = useState("");
  const [inviteConfirm, setInviteConfirm] = useState("");
  const [staffUsers, setStaffUsers] = useState<Row[]>([]);
  const [staffInvites, setStaffInvites] = useState<Row[]>([]);
  const [inboundEmails, setInboundEmails] = useState<Row[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Content Editor");
  const [staffRoles, setStaffRoles] = useState<string[]>([]);
  const [queryTab, setQueryTab] = useState<"website" | "email">("website");
  const [securityState, setSecurityState] = useState<Row | null>(null);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpUrl, setTotpUrl] = useState("");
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
  const [pwOpen, setPwOpen] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwCode, setPwCode] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [memberType, setMemberType] = useState("individual");
  const [memberExpiry, setMemberExpiry] = useState("");
  const [shopTab, setShopTab] = useState<"products" | "orders" | "discounts" | "reviews">("products");
  const [shopProducts, setShopProducts] = useState<Row[]>([]);
  const [shopCategories, setShopCategories] = useState<Row[]>([]);
  const [shopDiscounts, setShopDiscounts] = useState<Row[]>([]);
  const [shopBundles, setShopBundles] = useState<Row[]>([]);
  const [shopReviews, setShopReviews] = useState<Row[]>([]);
  const [shopStats, setShopStats] = useState<Row | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Row | null>(null);
  const [orderStatus, setOrderStatus] = useState("processing");
  const [orderCarrier, setOrderCarrier] = useState("");
  const [orderTracking, setOrderTracking] = useState("");
  const [orderMessage, setOrderMessage] = useState("");
  const [canned, setCanned] = useState<Row[]>([]);
  const [templates, setTemplates] = useState<Row[]>([]);
  const [notifStats, setNotifStats] = useState<Row | null>(null);
  const [templateForm, setTemplateForm] = useState({ key: "", name: "", channel: "email", subject: "", body: "" });
  const [testRecipient, setTestRecipient] = useState("");
  const [roleCatalog, setRoleCatalog] = useState<Record<string, string[]>>({});
  const [rolePolicies, setRolePolicies] = useState<Row[]>([]);
  const [roleName, setRoleName] = useState("Content Editor");
  const [roleMatrix, setRoleMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [toggles, setToggles] = useState<Record<string, boolean>>({});
  const [testPhone, setTestPhone] = useState("");
  const [providerMsg, setProviderMsg] = useState("");
  const [inboxThread, setInboxThread] = useState<Row | null>(null);
  const [inboxKind, setInboxKind] = useState<"website" | "email">("website");
  const [replyBody, setReplyBody] = useState("");
  const [replySubject, setReplySubject] = useState("");
  const [replyChannel, setReplyChannel] = useState("email");
  const [assignTo, setAssignTo] = useState("");
  const [chatUnread, setChatUnread] = useState(0);
  const [showEventWizard, setShowEventWizard] = useState(false);
  const [showPledgeWizard, setShowPledgeWizard] = useState(false);
  const [showPetitionWizard, setShowPetitionWizard] = useState(false);
  const [showProductWizard, setShowProductWizard] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [eventForm, setEventForm] = useState({ title: "", slug: "", format: "physical", venue: "", online_url: "", description: "", google_form_url: "", capacity: "", starts_at: "", recurrence: "none", price_ksh: "0" });
  const [eventUploads, setEventUploads] = useState<{ file?: File; url?: string }[]>([]);
  const [pledgeForm, setPledgeForm] = useState({ donor_name: "", phone: "", email: "", kind: "books", description: "", quantity: "", estimated_value_ksh: "", fund: "" });
  const [petitionMode, setPetitionMode] = useState<"manual" | "import">("manual");
  const [petitionImportFile, setPetitionImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<Record<string, unknown> | null>(null);
  const [petitionUploads, setPetitionUploads] = useState<{ file?: File; url?: string }[]>([]);
  const [petitionAnalytics, setPetitionAnalytics] = useState<Record<string, unknown> | null>(null);
  const [productForm, setProductForm] = useState({ name: "", slug: "", description: "", price_ksh: "", stock: "0", category: "" });
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productUploads, setProductUploads] = useState<{ file?: File; url?: string }[]>([]);
  const [discountForm, setDiscountForm] = useState({ code: "", kind: "percent", value: "", min_spend_ksh: "0" });
  const [bundleForm, setBundleForm] = useState({ name: "", slug: "", price_ksh: "" });
  const [bundleItems, setBundleItems] = useState<number[]>([]);
  const [cannedForm, setCannedForm] = useState({ title: "", category: "", mailbox: "general", subject: "", body: "" });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [heroSlides, setHeroSlides] = useState<Row[]>([]);
  const [pageSectionsList, setPageSectionsList] = useState<Row[]>([]);
  const [heroForm, setHeroForm] = useState({ eyebrow: "", title: "", text: "", image_url: "", video_url: "", cta_label: "", cta_url: "", sort_order: "1" });
  const [sectionForm, setSectionForm] = useState({ page_key: "home", section_key: "", heading: "", body: "", image_url: "", sort_order: "1", is_draft: true });
  const [editingSectionId, setEditingSectionId] = useState<number | null>(null);
  const [mediaUpload, setMediaUpload] = useState<{ file?: File; url?: string } | null>(null);
  const forcedSetup = Boolean(securityState && (securityState.must_setup_2fa as boolean) && !(securityState.totp_enabled as boolean));
  const [myMatrix, setMyMatrix] = useState<Record<string, Record<string, boolean>>>({});
  const [systemInfo, setSystemInfo] = useState<Row | null>(null);
  const [auditRows, setAuditRows] = useState<Row[]>([]);
  const [statusMemberId, setStatusMemberId] = useState("");
  const [statusValue, setStatusValue] = useState("suspended");

  const load = useCallback(async () => {
    setRefreshTick((n) => n + 1);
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
      settle(api.listProducts(), (r) => setShopProducts(r.results as unknown as Row[])),
      settle(api.listCategories(), (r) => setShopCategories(r.results)),
      settle(api.listDiscounts(), (r) => setShopDiscounts(r.results)),
      settle(api.listBundles(), (r) => setShopBundles(r.results)),
      settle(api.listReviews(), (r) => setShopReviews(r.results)),
      settle(api.shopStats(), (r) => setShopStats(r)),
      settle(api.listCanned(), (r) => setCanned(r.results)),
      settle(api.listTemplates(), (r) => setTemplates(r.results)),
      settle(api.notificationStats(), (r) => setNotifStats(r)),
      settle(api.staffRolePolicies(), (r) => { setRoleCatalog(r.catalog); setRolePolicies(r.roles); }),
      settle(api.siteToggles(), (r) => setToggles((r.toggles ?? r) as Record<string, boolean>)),
      settle(api.chatUnread(), (r) => setChatUnread(r.unread)),
      settle(api.securityAudit(), (r) => setAuditRows(r.results)),
      settle(api.myPermissions(), (r) => setMyMatrix(r.matrix)),
      settle(api.systemInfo(), (r) => setSystemInfo(r)),
      settle(api.listHeroSlides(), (r) => setHeroSlides(r.results)),
      settle(api.listPageSections(), (r) => setPageSectionsList(r.results)),
    ]);
  }, []);

  useEffect(() => {
    if (loggedIn) void load();
  }, [loggedIn, load]);

  useEffect(() => {
    document.querySelector(".staff-nav button.active")?.scrollIntoView({ block: "nearest" });
  }, [section]);

  // Mandatory onboarding: invited staff stay on Security until TOTP is enabled.
  useEffect(() => {
    if (loggedIn && securityState?.must_setup_2fa && !securityState?.totp_enabled) {
      setSection("security");
    }
  }, [loggedIn, securityState]);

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
      const row = result as unknown as Row;
      if (row.setup_required) {
        setSecurityState({ must_setup_2fa: true, totp_enabled: false });
      }
      if (row.must_reset_password) setMustSetPassword(true);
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
    chat: chatUnread,
    petitions: signatures.length,
  };

  if (!loggedIn) {
    if (inviteToken) return (
      <main className="narrow staff-auth-page">
        <span className="eyebrow">AIK staff workspace</span><h1>Accept your invitation</h1>
        <p>Create a strong password to activate your staff account. You’ll verify sign-ins with email OTP or an authenticator app.</p>
        <form className="form-card" onSubmit={(ev) => { ev.preventDefault(); if (invitePassword !== inviteConfirm) { setError("Passwords do not match — please enter the same password twice."); return; } void api.acceptStaffInvite(inviteToken, invitePassword).then(() => { setInviteToken(""); window.history.replaceState({}, "", "/staff"); setNotice("Invitation accepted. Sign in to continue."); }).catch((err) => setError(err instanceof Error ? err.message : "Invitation could not be accepted.")); }}>
          <PasswordField label="Password" minLength={12} autoComplete="new-password" value={invitePassword} onChange={setInvitePassword} required />
          <PasswordStrength password={invitePassword} />
          <PasswordField label="Confirm password" minLength={12} autoComplete="new-password" value={inviteConfirm} onChange={setInviteConfirm} required />
          {inviteConfirm && invitePassword !== inviteConfirm && <p className="error">Passwords do not match.</p>}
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
        </form> : showReset ? (
          <div className="form-card">
            <h2>Reset your staff password</h2>
            <p className="muted">
              Enter your staff email — a one-time code will be sent to it.
              Entering that code confirms it’s you. After resetting, you’ll sign in
              again and still pass the usual email/authenticator check.
            </p>
            {resetStep === 1 && (
              <form onSubmit={async (ev) => {
                ev.preventDefault(); setError(""); setResetMessage("");
                try {
                  const res = await api.requestPasswordReset(resetEmail.trim());
                  setResetMessage(res.message); setResetStep(2);
                } catch (err) { setError(err instanceof Error ? err.message : "Could not request a reset code."); }
              }}>
                <label>Staff email<input type="email" value={resetEmail} onChange={(ev) => setResetEmail(ev.target.value)} required autoComplete="email" /></label>
                {resetMessage && <p className="status">{resetMessage}</p>}
                {error && <p className="error">{error}</p>}
                <button type="submit" className="btn primary">Send reset code</button>
              </form>
            )}
            {resetStep === 2 && (
              <form onSubmit={async (ev) => {
                ev.preventDefault(); setError("");
                if (resetNewPassword !== resetConfirm) { setError("Passwords do not match — please enter the same new password twice."); return; }
                try {
                  const res = await api.confirmPasswordReset(resetEmail.trim(), resetCode.trim(), resetNewPassword);
                  setResetMessage(res.message); setResetStep(3);
                  setResetCode(""); setResetNewPassword("");
                } catch (err) { setError(err instanceof Error ? err.message : "Could not reset your password."); }
              }}>
                <label>One-time code from your email<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={resetCode} onChange={(ev) => setResetCode(ev.target.value.replace(/\D/g, ""))} required /></label>
                <PasswordField label="New password (12+ characters)" value={resetNewPassword} onChange={setResetNewPassword} required autoComplete="new-password" minLength={12} />
                <PasswordStrength password={resetNewPassword} email={resetEmail} />
                <PasswordField label="Confirm new password" value={resetConfirm} onChange={setResetConfirm} required autoComplete="new-password" minLength={12} />
                {resetConfirm && resetNewPassword !== resetConfirm && <p className="error">Passwords do not match.</p>}
                {resetMessage && <p className="status">{resetMessage}</p>}
                {error && <p className="error">{error}</p>}
                <button type="submit" className="btn primary">Set new password</button>
              </form>
            )}
            {resetStep === 3 && (
              <>
                {resetMessage && <p className="status">{resetMessage}</p>}
                <p className="muted">All previous sign-ins were revoked — sign in with your new password.</p>
              </>
            )}
            <p><button type="button" className="linklike" onClick={() => { setShowReset(false); setResetStep(1); setResetMessage(""); setError(""); }}>← Back to staff sign-in</button></p>
          </div>
        ) : <>
          <form onSubmit={login} className="form-card">
            <label>Email or username<input value={username} onChange={(ev) => setUsername(ev.target.value)} required autoComplete="username" /></label>
            <PasswordField label="Password" value={password} onChange={setPassword} required autoComplete="current-password" />
            {error && <p className="error">{error}</p>}
            <button type="submit" className="btn primary">Continue securely</button>
            <p><button type="button" className="linklike" onClick={() => { setShowReset(true); setError(""); }}>Forgot your password?</button></p>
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

  if (mustSetPassword || Boolean(securityState?.must_reset_password)) {
    return (
      <main className="narrow staff-auth-page">
        <span className="eyebrow">AIK staff workspace</span>
        <h1>Set your password</h1>
        <p>
          Your identity is verified. As part of onboarding you must choose your own password
          before the portal unlocks{forcedSetup ? " (an authenticator setup follows)" : ""}.
        </p>
        <form className="form-card" onSubmit={async (ev) => {
          ev.preventDefault();
          setError("");
          if (newStaffPw !== confirmStaffPw) {
            setError("Passwords do not match — please enter the same password twice.");
            return;
          }
          try {
            await api.staffSecurity({ action: "set-password", password: newStaffPw });
            setMustSetPassword(false);
            setSecurityState((s) => ({ ...(s ?? {}), must_reset_password: false }));
            setNewStaffPw(""); setConfirmStaffPw("");
            setNotice("Password set. Continuing with security setup…");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not set your password.");
          }
        }}>
          <PasswordField label="New password" value={newStaffPw} onChange={setNewStaffPw} required autoComplete="new-password" minLength={12} />
          <PasswordStrength password={newStaffPw} username={String(securityState?.username ?? "")} email={String(securityState?.email ?? "")} />
          <PasswordField label="Confirm password" value={confirmStaffPw} onChange={setConfirmStaffPw} required autoComplete="new-password" minLength={12} />
          {confirmStaffPw && newStaffPw !== confirmStaffPw && <p className="error">Passwords do not match.</p>}
          {error && <p className="error">{error}</p>}
          {notice && <p className="status">{notice}</p>}
          <div className="cta-row">
            <button type="submit" className="btn primary">Save password &amp; continue</button>
            <button type="button" className="btn" onClick={() => { void api.logout().catch(() => undefined); setToken(null); setLoggedIn(false); setMustSetPassword(false); }}>Sign out</button>
          </div>
        </form>
      </main>
    );
  }

  if (forcedSetup) {
    return (
      <TotpSetup
        onComplete={() => {
          setSecurityState((s) => ({ ...(s ?? {}), totp_enabled: true, must_setup_2fa: false }));
          void load();
        }}
        onSignOut={() => { setToken(null); setLoggedIn(false); }}
      />
    );
  }

  return (
    <main className="staff-main">
      <div className={`staff-layout${sidebarCollapsed ? " collapsed" : ""}${mobileNavOpen ? " nav-open" : ""}`}>
        {mobileNavOpen && <button type="button" className="staff-nav-backdrop" aria-label="Close menu" onClick={() => setMobileNavOpen(false)} />}
        <aside className="staff-sidebar" aria-label="Staff sections">
          <div className="staff-sidebar-head">
            <strong><img src="/aik-logo.png" alt="" /> AIK Staff</strong>
            <span>Management workspace</span>
            <button type="button" className="staff-preview-btn" onClick={onPreview}>↗ Preview website</button>
            <button type="button" className="staff-collapse-btn" title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>{sidebarCollapsed ? "»" : "«"}</button>
          </div>
          <nav className="staff-nav">
            {SECTION_GROUPS.map((group) => (
              <div key={group.title} className="staff-nav-group">
                <div className="staff-nav-group-title">{group.title}</div>
                {group.ids.map((id) => {
                  const s = SECTIONS.find((x) => x.id === id);
                  if (!s) return null;
                  const svc: Record<string, string> = {
                    overview: "dashboard", visitors: "visitors", payments: "payments", funds: "funds",
                    expenses: "expenses", pledges: "pledges", members: "members", events: "events",
                    petitions: "petitions", media: "media", content: "content", pages: "content",
                    shop: "shop", enquiries: "inbox", notifications: "notifications",
                    staff: "staff", security: "security", settings: "settings", chat: "chat", profile: "security",
                  };
                  const noView = myMatrix[svc[s.id] ?? ""] && myMatrix[svc[s.id] ?? ""]?.view === false;
                  const locked = (forcedSetup && s.id !== "security") || noView;
                  return (
                    <button
                      key={s.id}
                      className={section === s.id ? "active" : ""}
                      disabled={locked}
                      title={locked ? (forcedSetup ? "Complete TOTP setup in Security first" : "Your role has no access to this section") : s.label}
                      onClick={() => { setSection(s.id); setNotice(""); setError(""); setMobileNavOpen(false); }}
                    >
                      <SectionIcon id={s.id} />
                      <span className="staff-nav-text">{s.label}</span>
                      {badges[s.id] ? <span className="staff-badge">{badges[s.id]}</span> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="staff-user-chip">
            {String(securityState?.avatar_url ?? "") ? (
              <img className="staff-avatar-img" src={String(securityState?.avatar_url)} alt="" />
            ) : (
              <span className="staff-avatar">{String(securityState?.username ?? "S").slice(0, 1).toUpperCase()}</span>
            )}
            <span className="staff-user-meta">
              <strong>{String(securityState?.username ?? "Staff")}</strong>
              <small>{Array.isArray(securityState?.groups) ? (securityState.groups as string[]).join(", ") : "Staff"}</small>
            </span>
          </div>
          <div className="staff-sidebar-foot">
            <button className="btn small preview-switch" onClick={onPreview}>↗ Preview website</button>
            <button className="btn small" onClick={() => void load()}>Refresh data</button>
            <button
              className="btn small"
              onClick={() => { void api.logout().catch(() => undefined); setToken(null); setLoggedIn(false); }}
            >
              Sign out
            </button>
          </div>
        </aside>

        <section className="staff-content">
          <button type="button" className="btn small staff-menu-btn" onClick={() => setMobileNavOpen(true)}>☰ Sections</button>
          {forcedSetup && (
            <p className="error" role="alert">
              Finish setting up two-factor authentication in <strong>Security &amp; sign-in</strong> to unlock the rest of the portal.
            </p>
          )}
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
              {stats && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Raised by purpose</h2>
                    <Donut segments={Object.entries(stats.payments.by_purpose_paid_ksh ?? {}).map(([label, value]) => ({ label, value: Number(value) }))} /></section>
                  <section className="chart-card"><h2>Cash-in trend</h2>
                    {timeseries ? <LineChart labels={timeseries.labels} values={timeseries.series.paid_ksh ?? []} label="Paid KES per day" format={(n) => `KES ${n.toLocaleString()}`} /> : <p className="muted">Loading…</p>}</section>
                </div>
              )}
              <button className="btn small" onClick={() => void api.exportCsv("/api/payments/export/", "aik-payments.csv")}>Export payments CSV</button>
              <DataTable<AdminPayment & Row> reloadKey={String(refreshTick)} fetchPath="/api/payments/" searchPlaceholder="Search reference, phone, email…"
                columns={[
                  { key: "reference", label: "Reference" }, { key: "purpose", label: "Purpose" },
                  { key: "fund", label: "Fund" }, { key: "amount_ksh", label: "Amount" },
                  { key: "name", label: "Name" }, { key: "status", label: "Status" },
                  { key: "mpesa_receipt", label: "Receipt" },
                ]} />
            </>
          )}

          {section === "members" && (
            <>
              <h1>Members</h1>
              {stats && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Members by status</h2><StatusChart values={stats.members.by_status} /></section>
                  <section className="chart-card"><h2>Membership health</h2>
                    <p className="big">{stats.members.active} active</p>
                    <p className="muted">{stats.members.total} total · {stats.members.renewals_due_30d} renewals due in 30 days</p></section>
                </div>
              )}
              <DataTable<AdminMember> reloadKey={String(refreshTick)} fetchPath="/api/memberships/" searchPlaceholder="Search name, email, phone, ref…"
                columns={[
                  { key: "id", label: "ID" }, { key: "member_ref", label: "Ref" },
                  { key: "full_name", label: "Name" }, { key: "phone", label: "Phone" },
                  { key: "membership_type", label: "Type" }, { key: "status", label: "Status" },
                  { key: "expiry_date", label: "Expiry" },
                  { key: "actions", label: "", render: (m) => (
                    <button type="button" className="btn small" onClick={() => {
                      setStatusMemberId(String(m.id)); setStatusValue(m.status); setMemberType(m.membership_type);
                      setMemberExpiry(m.expiry_date ?? "");
                    }}>Edit</button>
                  ) },
                ]} />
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
              {stats?.finance && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Raised by fund</h2>
                    <Donut segments={stats.finance.funds.map((x) => ({ label: x.title, value: x.raised_ksh }))} /></section>
                </div>
              )}
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/payments/funds/" searchPlaceholder="Search funds…"
                columns={[
                  { key: "slug", label: "Slug" }, { key: "title", label: "Title" },
                  { key: "goal_ksh", label: "Goal" }, { key: "raised_ksh", label: "Raised" },
                  { key: "spent_ksh", label: "Spent" }, { key: "progress_pct", label: "Progress %" },
                  { key: "is_active", label: "Active" },
                ]} />
              <Wizard
                title="Create a fund / appeal"
                confirmLabel="Create fund"
                onConfirm={async () => {
                  await api.createFund({ ...fundForm, goal_ksh: fundForm.goal_ksh ? Number(fundForm.goal_ksh) : null, is_active: true });
                  void load();
                }}
                steps={[
                  { key: "details", title: "Fund details", validate: () => (!fundForm.title.trim() ? "Enter a title." : !fundForm.slug.trim() ? "Enter a URL slug." : null),
                    render: () => (<>
                      <label>Title *<input value={fundForm.title} onChange={f.fund("title")} /></label>
                      <label>Slug *<input value={fundForm.slug} onChange={f.fund("slug")} placeholder="e.g. emergency-relief" /></label>
                      <label>Description<textarea value={fundForm.description} onChange={f.fund("description")} /></label>
                      <label>Goal (KES, blank = open-ended)<input type="number" value={fundForm.goal_ksh} onChange={f.fund("goal_ksh")} /></label>
                    </>) },
                ]}
                review={() => (
                  <div className="form-card">
                    <p><strong>{fundForm.title || "—"}</strong> · /{fundForm.slug || "…"}</p>
                    <p>{fundForm.description}</p>
                    <p className="muted">Goal: {fundForm.goal_ksh ? `KES ${Number(fundForm.goal_ksh).toLocaleString()}` : "open-ended"}</p>
                  </div>
                )}
              />
            </>
          )}

          {section === "expenses" && (
            <>
              <h1>Expenses</h1>
              {stats?.finance && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Verified spend by category</h2>
                    <BarList format={(n) => `KES ${n.toLocaleString()}`}
                      items={Object.entries(stats.finance.expenses_by_category_ksh ?? {}).map(([label, value]) => ({ label, value: Number(value) }))} /></section>
                  <section className="chart-card"><h2>Pending verification</h2>
                    <p className="big">{stats.finance.expenses_pending_verification}</p>
                    <p className="muted">Draft expenses awaiting a Treasurer’s verify/reject below.</p></section>
                </div>
              )}
              <button className="btn small" onClick={() => void api.exportCsv("/api/payments/expenses/export/", "aik-expenses.csv")}>Export expenses CSV</button>
              <Wizard
                title="Record an expense"
                confirmLabel="Record expense (draft)"
                onConfirm={async () => {
                  await api.createExpense({ ...expenseForm, fund: expenseForm.fund ? Number(expenseForm.fund) : null, amount_ksh: Number(expenseForm.amount_ksh) });
                  void load();
                }}
                steps={[
                  { key: "details", title: "Expense details", validate: () => (!expenseForm.title.trim() ? "Enter a title." : !expenseForm.amount_ksh ? "Enter the amount." : !expenseForm.payee.trim() ? "Enter the payee." : !expenseForm.expense_date ? "Pick the date." : null),
                    render: () => (<>
                      <label>Fund<select value={expenseForm.fund} onChange={(e) => setExpenseForm({ ...expenseForm, fund: e.target.value })}>
                        <option value="">General / no fund</option>
                        {funds.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                      </select></label>
                      <label>Title *<input value={expenseForm.title} onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })} /></label>
                      <label>Category<select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}>
                        {["operations", "events", "media", "legal", "welfare", "travel", "equipment", "other"].map((c) => <option key={c}>{c}</option>)}
                      </select></label>
                      <label>Amount (KES) *<input type="number" value={expenseForm.amount_ksh} onChange={(e) => setExpenseForm({ ...expenseForm, amount_ksh: e.target.value })} /></label>
                      <label>Payee *<input value={expenseForm.payee} onChange={(e) => setExpenseForm({ ...expenseForm, payee: e.target.value })} /></label>
                      <label>Date *<input type="date" value={expenseForm.expense_date} onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })} /></label>
                    </>) },
                  { key: "receipt", title: "Receipt",
                    render: () => (<>
                      <label>Method<select value={expenseForm.method} onChange={(e) => setExpenseForm({ ...expenseForm, method: e.target.value })}>
                        {["mpesa", "bank", "cash", "card", "other"].map((m) => <option key={m}>{m}</option>)}
                      </select></label>
                      <label>Receipt reference (M-Pesa code, invoice #…)<input value={expenseForm.receipt_ref} onChange={(e) => setExpenseForm({ ...expenseForm, receipt_ref: e.target.value })} /></label>
                    </>) },
                ]}
                review={() => (
                  <div className="form-card">
                    <p><strong>{expenseForm.title}</strong> · KES {Number(expenseForm.amount_ksh || 0).toLocaleString()} · {expenseForm.category}</p>
                    <p className="muted">Payee: {expenseForm.payee} · {expenseForm.expense_date} · {expenseForm.method}{expenseForm.receipt_ref ? ` · Ref ${expenseForm.receipt_ref}` : ""}</p>
                    <p className="muted">Saved as draft — a Treasurer verifies it before it counts against the fund.</p>
                  </div>
                )}
              />
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/payments/expenses/" searchPlaceholder="Search expenses…"
                columns={[
                  { key: "title", label: "Title" }, { key: "category", label: "Category" },
                  { key: "amount_ksh", label: "Amount" }, { key: "payee", label: "Payee" },
                  { key: "status", label: "Status" },
                  { key: "actions", label: "", render: (e) => e.status === "draft" ? (
                    <><button type="button" className="btn small" onClick={() => void act("Expense verified", () => api.verifyExpense(Number(e.id)))}>Verify</button>{" "}
                    <button type="button" className="btn small" onClick={() => void act("Expense rejected", () => api.rejectExpense(Number(e.id)))}>Reject</button></>
                  ) : null },
                ]} />
            </>
          )}

          {section === "pledges" && (
            <>
              <h1>Pledges</h1>
              {stats?.finance && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Pledges by kind</h2>
                    <Donut segments={Object.entries(stats.finance.pledges_by_kind ?? {}).map(([label, value]) => ({ label, value: Number(value) }))} /></section>
                </div>
              )}
              <button type="button" className="btn primary" onClick={() => setShowPledgeWizard(!showPledgeWizard)}>
                {showPledgeWizard ? "Close pledge creator" : "+ Create pledge (guided)"}
              </button>
              {showPledgeWizard && (
                <Wizard
                  title="Create a pledge"
                  confirmLabel="Record pledge"
                  onCancel={() => setShowPledgeWizard(false)}
                  onConfirm={async () => {
                    await api.createPledge({
                      ...pledgeForm,
                      fund: pledgeForm.fund ? Number(pledgeForm.fund) : null,
                      quantity: pledgeForm.quantity ? Number(pledgeForm.quantity) : null,
                      estimated_value_ksh: pledgeForm.estimated_value_ksh ? Number(pledgeForm.estimated_value_ksh) : null,
                    });
                    setShowPledgeWizard(false);
                    void load();
                  }}
                  steps={[
                    { key: "donor", title: "Donor", validate: () => (!pledgeForm.donor_name.trim() ? "Enter the donor's name." : !pledgeForm.phone.trim() ? "Enter a phone number." : null),
                      render: () => (<>
                        <label>Donor name *<input value={pledgeForm.donor_name} onChange={(e) => setPledgeForm({ ...pledgeForm, donor_name: e.target.value })} /></label>
                        <label>Phone *<input value={pledgeForm.phone} onChange={(e) => setPledgeForm({ ...pledgeForm, phone: e.target.value })} /></label>
                        <label>Email<input type="email" value={pledgeForm.email} onChange={(e) => setPledgeForm({ ...pledgeForm, email: e.target.value })} /></label>
                        <label>Fund<select value={pledgeForm.fund} onChange={(e) => setPledgeForm({ ...pledgeForm, fund: e.target.value })}>
                          <option value="">Where most needed</option>
                          {funds.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                        </select></label>
                      </>) },
                    { key: "item", title: "The pledge", validate: () => (!pledgeForm.description.trim() ? "Describe what is being pledged." : null),
                      render: () => (<>
                        <label>Kind<select value={pledgeForm.kind} onChange={(e) => setPledgeForm({ ...pledgeForm, kind: e.target.value })}>
                          {["money", "books", "items", "time", "skills", "other"].map((k) => <option key={k}>{k}</option>)}
                        </select></label>
                        <label>Description *<textarea rows={3} value={pledgeForm.description} onChange={(e) => setPledgeForm({ ...pledgeForm, description: e.target.value })} /></label>
                        <label>Quantity<input type="number" value={pledgeForm.quantity} onChange={(e) => setPledgeForm({ ...pledgeForm, quantity: e.target.value })} /></label>
                        <label>Estimated value (KES)<input type="number" value={pledgeForm.estimated_value_ksh} onChange={(e) => setPledgeForm({ ...pledgeForm, estimated_value_ksh: e.target.value })} /></label>
                      </>) },
                  ]}
                  review={() => (<div className="form-card">
                    <p><strong>{pledgeForm.donor_name}</strong> · {pledgeForm.phone} · {pledgeForm.email || "no email"}</p>
                    <p>Pledges <strong>{pledgeForm.kind}</strong>: {pledgeForm.description}</p>
                    <p className="muted">Quantity: {pledgeForm.quantity || "—"} · Est. value: {pledgeForm.estimated_value_ksh ? `KES ${Number(pledgeForm.estimated_value_ksh).toLocaleString()}` : "—"}</p>
                  </div>)}
                />
              )}
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/payments/pledges/" searchPlaceholder="Search pledges…"
                columns={[
                  { key: "donor_name", label: "Donor" }, { key: "kind", label: "Kind" },
                  { key: "description", label: "What" }, { key: "phone", label: "Phone" },
                  { key: "status", label: "Status" },
                  { key: "actions", label: "", render: (pl) => (<>
                    <button type="button" className="btn small" onClick={() => void act("Pledge contacted", () => api.updatePledgeStatus(Number(pl.id), "contacted"))}>Contacted</button>{" "}
                    <button type="button" className="btn small" onClick={() => void act("Pledge fulfilled", () => api.updatePledgeStatus(Number(pl.id), "fulfilled"))}>Fulfilled</button>
                  </>) },
                ]} />
            </>
          )}

          {section === "petitions" && (
            <>
              <h1>Petitions</h1>
              <button type="button" className="btn primary" onClick={() => setShowPetitionWizard(!showPetitionWizard)}>
                {showPetitionWizard ? "Close petition creator" : "+ Create / import petition (guided)"}
              </button>
              {showPetitionWizard && (
                <Wizard
                  title="Create a petition"
                  confirmLabel={petitionMode === "import" ? "Import petitions as drafts" : "Create petition draft"}
                  onCancel={() => setShowPetitionWizard(false)}
                  onConfirm={async () => {
                    if (petitionMode === "import") {
                      if (!petitionImportFile) throw new Error("Choose a CSV/JSON/TXT/DOCX file first.");
                      const fd = new FormData();
                      fd.append("file", petitionImportFile);
                      await api.importPetitions(fd, false);
                    } else {
                      const created = (await api.createPetition({ ...petitionForm, goal_count: Number(petitionForm.goal_count), status: "draft" })) as unknown as Petition;
                      for (const up of petitionUploads) {
                        const fd = new FormData();
                        fd.append("title", up.file ? up.file.name : "Supporting media");
                        fd.append("kind", "document");
                        if (up.file) fd.append("file", up.file);
                        if (up.url) fd.append("external_url", up.url);
                        await api.uploadPetitionAttachment(created.slug, fd);
                      }
                    }
                    setShowPetitionWizard(false);
                    void load();
                  }}
                  steps={[
                    { key: "source", title: "Source",
                      validate: () => (petitionMode === "import" && !petitionImportFile ? "Choose a file to import." : null),
                      render: () => (<>
                        <label>How are we creating this petition?
                          <select value={petitionMode} onChange={(e) => setPetitionMode(e.target.value as "manual" | "import")}>
                            <option value="manual">Fill in the form</option>
                            <option value="import">Import from a file (CSV / JSON / TXT / DOCX)</option>
                          </select>
                        </label>
                        {petitionMode === "import" && (
                          <>
                            <label>Petition file<input type="file" accept=".csv,.json,.txt,.docx"
                              onChange={(e) => { setPetitionImportFile(e.target.files?.[0] ?? null); setImportPreview(null); }} /></label>
                            <button type="button" className="btn small" disabled={!petitionImportFile}
                              onClick={async () => {
                                if (!petitionImportFile) return;
                                const fd = new FormData(); fd.append("file", petitionImportFile);
                                try { setImportPreview(await api.importPetitions(fd, true)); }
                                catch (err) { setError(err instanceof Error ? err.message : "Preview failed."); }
                              }}>Preview import</button>
                            {importPreview && (
                              <div className="form-card">
                                <p>{String(importPreview.valid ?? 0)} valid of {String(importPreview.total ?? 0)} rows</p>
                                <GenericTable rows={(importPreview.rows as Row[] | undefined) ?? []} cols={["title", "target_authority", "errors"]} />
                              </div>
                            )}
                            <p className="muted">Columns: Title, Summary, The Ask, Target, Goal (aliases accepted). Invalid rows are reported, valid ones import as drafts.</p>
                          </>
                        )}
                      </>) },
                    { key: "details", title: "Details",
                      validate: () => (petitionMode === "import" ? null : (!petitionForm.title.trim() ? "Enter a title." : !petitionForm.the_ask.trim() ? "Enter the specific ask." : null)),
                      render: () => petitionMode === "import"
                        ? <p className="muted">Imported petitions take their details from the file — review the preview on the previous step.</p>
                        : (<>
                          <label>Title *<input value={petitionForm.title} onChange={(e) => setPetitionForm({ ...petitionForm, title: e.target.value })} /></label>
                          <label>Slug *<input value={petitionForm.slug} onChange={(e) => setPetitionForm({ ...petitionForm, slug: e.target.value })} /></label>
                          <label>Summary *<textarea value={petitionForm.summary} onChange={(e) => setPetitionForm({ ...petitionForm, summary: e.target.value })} /></label>
                          <label>The ask *<textarea value={petitionForm.the_ask} onChange={(e) => setPetitionForm({ ...petitionForm, the_ask: e.target.value })} /></label>
                          <label>Target authority *<input value={petitionForm.target_authority} onChange={(e) => setPetitionForm({ ...petitionForm, target_authority: e.target.value })} /></label>
                          <label>Signature goal<input type="number" value={petitionForm.goal_count} onChange={(e) => setPetitionForm({ ...petitionForm, goal_count: e.target.value })} /></label>
                        </>) },
                    { key: "attachments", title: "Files & media",
                      render: () => (<>
                        <p className="muted">Briefs, evidence, audio/video, images or blog links attached to the petition (optional, can be added later too).</p>
                        <MediaUploader multiple onReady={(r) => setPetitionUploads((u) => [...u, r])} />
                        <p className="muted">{petitionUploads.length} attachment(s) queued</p>
                      </>) },
                  ]}
                  review={() => petitionMode === "import" ? (
                    <p>Import <strong>{String(importPreview?.valid ?? "preview first")}</strong> valid petition(s) as drafts from the file.</p>
                  ) : (
                    <div className="form-card">
                      <p><strong>{petitionForm.title}</strong> → {petitionForm.target_authority}</p>
                      <p>{petitionForm.the_ask}</p>
                      <p className="muted">Goal: {petitionForm.goal_count} signatures · Attachments: {petitionUploads.length}</p>
                    </div>
                  )}
                />
              )}
              {petitionAnalytics && (
                <section className="form-card">
                  <h3>Petition analytics — {String(petitionAnalytics.petition ?? "")}</h3>
                  <LineChart labels={(petitionAnalytics.daily as { labels: string[] }).labels}
                             values={(petitionAnalytics.daily as { counts: number[] }).counts}
                             label="Verified signatures per day (30 days)" />
                  <GenericTable rows={(petitionAnalytics.by_county as Row[] | undefined) ?? []} cols={["county", "n"]} />
                </section>
              )}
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

              <DataTable<Petition> reloadKey={String(refreshTick)} fetchPath="/api/petitions/petitions/" searchPlaceholder="Search petitions…"
                columns={[
                  { key: "slug", label: "Slug" }, { key: "title", label: "Title" },
                  { key: "status", label: "Status" }, { key: "signature_count", label: "Signatures" },
                  { key: "goal_count", label: "Goal" },
                  { key: "actions", label: "", render: (pt) => (
                    <button type="button" className="btn small" onClick={async () => {
                      try { setPetitionAnalytics(await api.petitionAnalytics(pt.slug)); }
                      catch (err) { setError(err instanceof Error ? err.message : "Analytics failed."); }
                    }}>Analytics</button>
                  ) },
                ]} />
              <p>{petitions.filter((p) => p.status !== "live").map((p) => (
                <span key={p.slug} style={{ marginRight: ".5rem" }}>
                  <button className="btn small" onClick={() => void act(`Petition ${p.slug} published`, () => api.updatePetition(p.slug, { status: "live" }))}>Publish {p.slug}</button>
                </span>
              ))}</p>
              <form onSubmit={(ev) => {
                ev.preventDefault();
                const fd = new FormData(ev.currentTarget);
                const slug = String(fd.get("update_slug") ?? "");
                void act("Petition update posted", async () => {
                  await api.createPetitionUpdate(slug, {
                    title: String(fd.get("update_title") ?? ""),
                    body: String(fd.get("update_body") ?? ""),
                    notify_signers: String(fd.get("notify_signers") ?? ""),
                  });
                });
              }} className="form-card">
                <h3>Post a petition update</h3>
                <label>Petition<select name="update_slug" required>
                  <option value="">Select petition…</option>
                  {petitions.map((pt) => <option key={pt.slug} value={pt.slug}>{pt.title}</option>)}
                </select></label>
                <label>Update title<input name="update_title" required /></label>
                <label>Update body<textarea name="update_body" rows={3} required /></label>
                <label className="check"><input type="checkbox" name="notify_signers" value="1" /> Email opted-in signers about this update</label>
                <button type="submit" className="btn primary">Publish update</button>
              </form>

              <h2>Signatures (masked)</h2>
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/petitions/signatures/" searchPlaceholder="Search signers…"
                columns={[
                  { key: "full_name", label: "Name" }, { key: "id_last4", label: "ID (last 4)" },
                  { key: "county", label: "County" }, { key: "phone_verified", label: "Phone verified" },
                  { key: "status", label: "Status" }, { key: "created_at", label: "Signed" },
                ]} />
            </>
          )}

          {section === "media" && (
            <>
              <h1>Media library</h1>
              <div className="chart-grid">
                <section className="chart-card"><h2>Most played (recent items)</h2>
                  <BarList items={[...mediaItems].sort((a, b) => b.plays_count - a.plays_count).slice(0, 5).map((m) => ({ label: m.title, value: m.plays_count }))} /></section>
                <section className="chart-card"><h2>Catalogue</h2>
                  <p className="big">{stats?.media?.published_items ?? mediaItems.length}</p>
                  <p className="muted">{stats?.media?.total_plays ?? 0} total plays · published items</p></section>
              </div>
              <Wizard
                title="Add media to the library"
                confirmLabel="Add to library"
                onConfirm={async () => {
                  const fd = new FormData();
                  Object.entries(mediaForm).forEach(([k, v]) => fd.append(k, v));
                  fd.append("origin", "created");
                  fd.append("is_published", "true");
                  if (mediaUpload?.file) fd.append("file", mediaUpload.file);
                  else if (mediaUpload?.url) fd.append("external_url", mediaUpload.url);
                  else if (mediaFile) fd.append("file", mediaFile);
                  await api.createMedia(fd);
                  setMediaUpload(null);
                  void load();
                }}
                steps={[
                  { key: "details", title: "Details", validate: () => (!mediaForm.title.trim() ? "Enter a title." : !mediaForm.slug.trim() ? "Enter a slug." : null),
                    render: () => (<>
                      <label>Title *<input value={mediaForm.title} onChange={(e) => setMediaForm({ ...mediaForm, title: e.target.value })} /></label>
                      <label>Slug *<input value={mediaForm.slug} onChange={(e) => setMediaForm({ ...mediaForm, slug: e.target.value })} /></label>
                      <label>Creator<input value={mediaForm.creator} onChange={(e) => setMediaForm({ ...mediaForm, creator: e.target.value })} /></label>
                      <label>Kind<select value={mediaForm.kind} onChange={(e) => setMediaForm({ ...mediaForm, kind: e.target.value })}>
                        {["book", "podcast", "playlist", "masterclass", "course", "conference_recording", "programme", "article", "video", "audio", "document"].map((k) => <option key={k}>{k}</option>)}
                      </select></label>
                    </>) },
                  { key: "hosting", title: "Hosting & upload",
                    render: () => (<>
                      <label>External URL (YouTube/Spotify/publisher)<input value={mediaForm.external_url} onChange={(e) => setMediaForm({ ...mediaForm, external_url: e.target.value })} /></label>
                      <label>Embed URL<input value={mediaForm.embed_url} onChange={(e) => setMediaForm({ ...mediaForm, embed_url: e.target.value })} /></label>
                      <label>Upload a file (PDF, Word, PowerPoint, audio, video, images…)
                        <input type="file" onChange={(e) => setMediaFile(e.target.files?.[0] ?? null)} />
                      </label>
                      <MediaUploader multiple={false} onReady={(r) => setMediaUpload(r)} />
                      <p className="muted">Cloudinary when configured (progress shown), otherwise stored with AIK and served from the media volume. PDFs/Office docs download; audio/video stream.</p>
                    </>) },
                  { key: "access", title: "Access & review",
                    render: () => (<>
                      <label>Access<select value={mediaForm.access} onChange={(e) => setMediaForm({ ...mediaForm, access: e.target.value })}>
                        <option value="public">Public</option><option value="members">Members only</option>
                      </select></label>
                      <div className="form-card">
                        <p><strong>{mediaForm.title}</strong> · {mediaForm.kind} · {mediaForm.access}</p>
                        {mediaForm.creator && <p className="muted">by {mediaForm.creator}</p>}
                      </div>
                    </>) },
                ]}
                review={() => (
                  <div className="form-card">
                    <p><strong>{mediaForm.title}</strong> · {mediaForm.kind} · {mediaForm.access} · AIK created</p>
                    <p className="muted">{mediaUpload?.url ? `Cloudinary: ${mediaUpload.url}` : mediaUpload?.file ? `Local upload: ${mediaUpload.file.name}` : mediaFile ? `File: ${mediaFile.name}` : mediaForm.external_url || "No file/link yet"}</p>
                  </div>
                )}
              />
              <DataTable<MediaItem> reloadKey={String(refreshTick)} fetchPath="/api/media/items/" searchPlaceholder="Search media…"
                columns={[
                  { key: "slug", label: "Slug" }, { key: "kind", label: "Type" },
                  { key: "origin", label: "Origin" }, { key: "access", label: "Access" },
                  { key: "plays_count", label: "Plays" },
                ]} />
            </>
          )}

          {section === "content" && (
            <>
              <h1>Articles &amp; blog — editor</h1>
              {stats?.content && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Published by category</h2>
                    <BarList items={Object.entries(stats.content.articles_by_category ?? {}).map(([label, value]) => ({ label: label || "uncategorised", value: Number(value) }))} /></section>
                  <section className="chart-card"><h2>Editorial pipeline</h2>
                    <p className="big">{stats.content.articles_total} articles</p>
                    <p className="muted">{stats.content.articles_drafts} drafts in progress</p></section>
                </div>
              )}
              <p className="muted">Write, upload a cover image or attachment, preview, then save as draft or publish. Publishing notifies matching subscribers automatically.</p>
              <ArticleEditor key={editingArticle?.id ?? "new"} initial={editingArticle}
                  authorSuggestions={staffUsers.map((u) => String(u.name || u.username || "")).filter(Boolean)}
                  onSaved={() => void load()} onDone={() => setEditingArticle(null)} />
              <h2>All articles</h2>
              <DataTable<Article> reloadKey={String(refreshTick)} fetchPath="/api/content/articles/" searchPlaceholder="Search articles…"
                columns={[
                  { key: "title", label: "Title" }, { key: "slug", label: "Slug" },
                  { key: "category", label: "Category" },
                  { key: "is_published", label: "Status", render: (a) => (a.is_published ? "live" : "draft") },
                  { key: "actions", label: "", render: (a) => (
                    <button type="button" className="btn small" onClick={() => setEditingArticle(a)}>Edit</button>
                  ) },
                ]} />
            </>
          )}

          {section === "events" && (
            <>
              <h1>Events &amp; RSVPs</h1>
              <button type="button" className="btn primary" onClick={() => setShowEventWizard(!showEventWizard)}>
                {showEventWizard ? "Close event creator" : "+ Create event (guided)"}
              </button>
              {showEventWizard && (
                <Wizard
                  title="Create an event"
                  confirmLabel="Create event"
                  onCancel={() => setShowEventWizard(false)}
                  onConfirm={async () => {
                    const fd = new FormData();
                    Object.entries(eventForm).forEach(([k, v]) => { if (k !== "starts_at") fd.append(k, v); });
                    fd.append("starts_at", new Date(eventForm.starts_at).toISOString());
                    const created = (await api.createEvent(fd)) as unknown as Row;
                    for (const up of eventUploads) {
                      const mfd = new FormData();
                      if (up.file) { mfd.append("file", up.file); mfd.append("kind", "image"); }
                      else if (up.url) { mfd.append("external_url", up.url); mfd.append("kind", up.url.match(/\.(mp4|webm)(\?|$)/i) ? "video" : "image"); }
                      await api.uploadEventMedia(Number(created.id), mfd);
                    }
                    setShowEventWizard(false);
                    setEventUploads([]);
                    void load();
                  }}
                  steps={[
                    { key: "details", title: "Details", validate: () => (!eventForm.title.trim() ? "Enter a title." : !eventForm.slug.trim() ? "Enter a URL slug." : eventForm.format === "online" && !eventForm.online_url.trim() ? "Online events must have a joining link." : eventForm.format === "physical" && !eventForm.venue.trim() ? "Physical events must have a venue." : null),
                      render: () => (<>
                        <label>Title *<input value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} /></label>
                        <label>Slug *<input value={eventForm.slug} onChange={(e) => setEventForm({ ...eventForm, slug: e.target.value })} placeholder="godless-corner-special" /></label>
                        <label>
                          Event type *
                          <select value={eventForm.format} onChange={(e) => setEventForm({ ...eventForm, format: e.target.value })}>
                            <option value="physical">Physical (in person)</option>
                            <option value="online">Online</option>
                          </select>
                        </label>
                        {eventForm.format === "online" ? (
                          <label>Joining link (required for online events) *<input value={eventForm.online_url} onChange={(e) => setEventForm({ ...eventForm, online_url: e.target.value })} placeholder="https://zoom.us/j/… or https://meet.google.com/…" required /></label>
                        ) : (
                          <label>Venue (required for physical events) *<input value={eventForm.venue} onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })} placeholder="e.g. Swiss-Belinn Hotel, Kileleshwa, Nairobi" required /></label>
                        )}
                        {eventForm.format === "online" && (
                          <label>Display note (optional)<input value={eventForm.venue} onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })} placeholder="e.g. Online (Zoom)" /></label>
                        )}
                        <label>Description<textarea rows={3} value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} /></label>
                        <label>Google Form RSVP link<input value={eventForm.google_form_url} onChange={(e) => setEventForm({ ...eventForm, google_form_url: e.target.value })} placeholder="https://docs.google.com/forms/…" /></label>
                        <label>Capacity (0 = unlimited)<input type="number" value={eventForm.capacity} onChange={(e) => setEventForm({ ...eventForm, capacity: e.target.value })} /></label>
                        <label>Price per person (KES, 0 = free)<input type="number" min={0} value={eventForm.price_ksh} onChange={(e) => setEventForm({ ...eventForm, price_ksh: e.target.value })} /></label>
                      </>) },
                    { key: "schedule", title: "Date & recurrence", validate: () => (!eventForm.starts_at ? "Pick the start date and time." : null),
                      render: () => (<>
                        <label>Starts at *<input type="datetime-local" value={eventForm.starts_at} onChange={(e) => setEventForm({ ...eventForm, starts_at: e.target.value })} /></label>
                        <label>Recurrence
                          <select value={eventForm.recurrence} onChange={(e) => setEventForm({ ...eventForm, recurrence: e.target.value })}>
                            <option value="none">One-off event</option>
                            <option value="weekly">Weekly (standing meeting)</option>
                            <option value="fortnightly">Fortnightly (standing meeting)</option>
                          </select>
                        </label>
                        <p className="muted">The two standing meetings (Atheist Wednesday weekly, Godless Corner fortnightly) auto-roll their dates — use Refresh below any time.</p>
                      </>) },
                    { key: "media", title: "Pictures & video",
                      render: () => (<>
                        <p className="muted">Optional gallery — events without media keep the clean card; with media they show a carousel.</p>
                        <MediaUploader multiple accept="image/*,video/*" onReady={(r) => setEventUploads((u) => [...u, r])} />
                        <p className="muted">{eventUploads.length} file(s) queued</p>
                      </>) },
                  ]}
                  review={() => (
                    <div className="form-card">
                      <p><strong>{eventForm.title || "—"}</strong> · {eventForm.format === "online" ? `Online${eventForm.venue ? ` (${eventForm.venue})` : ""}` : eventForm.venue || "venue TBC"}</p>
                      <p>{eventForm.starts_at ? new Date(eventForm.starts_at).toLocaleString() : "—"} · {eventForm.recurrence}</p>
                      <p>{eventForm.description}</p>
                      <p className="muted">Capacity: {eventForm.capacity || "unlimited"} · Media: {eventUploads.length} file(s)</p>
                    </div>
                  )}
                />
              )}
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
              <h2>Attendees</h2>
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/events/attendees/" searchPlaceholder="Search name, phone, ticket…"
                columns={[
                  { key: "name", label: "Name" }, { key: "event_title", label: "Event" },
                  { key: "ticket_code", label: "Ticket" }, { key: "status", label: "Status" },
                  { key: "checked_in", label: "Checked in" },
                ]} />
            </>
          )}

          {section === "shop" && (
            <>
              <h1>Shop</h1>
              {shopStats && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Revenue by product</h2>
                    <BarList items={((shopStats.by_product as Row[] | undefined) ?? []).map((r) => ({ label: String(r.product__name ?? "—"), value: Number(r.revenue ?? 0) }))} format={(n) => `KES ${n.toLocaleString()}`} /></section>
                  <section className="chart-card"><h2>Sales by category</h2>
                    <Donut segments={((shopStats.by_category as Row[] | undefined) ?? []).map((r) => ({ label: String(r.product__category__name ?? "Uncategorised"), value: Number(r.revenue ?? 0) }))} /></section>
                  <section className="chart-card"><h2>Reviews</h2>
                    <p className="big">{shopStats.reviews_avg ? Number(shopStats.reviews_avg).toFixed(1) : "—"} ★</p>
                    <p className="muted">{String(shopStats.reviews_count ?? 0)} reviews · {String(shopStats.orders_paid ?? 0)} paid orders · {String(shopStats.bundles_sold ?? 0)} bundles sold</p></section>
                </div>
              )}
              <div className="inbox-tabs" role="tablist" aria-label="Shop sections">
                {(["products", "orders", "discounts", "reviews"] as const).map((tab) => (
                  <button key={tab} type="button" className={shopTab === tab ? "active" : ""} onClick={() => setShopTab(tab)}>
                    {tab === "discounts" ? "Discounts & bundles" : tab[0].toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>

              {shopTab === "products" && (
                <>
                  <button type="button" className="btn primary" onClick={() => { setEditingProductId(null); setShowProductWizard(!showProductWizard); }}>
                    {showProductWizard ? "Close creator" : "+ Create product (guided)"}
                  </button>
                  {showProductWizard && (
                    <Wizard
                      title={editingProductId ? "Edit product" : "Create a product"}
                      confirmLabel={editingProductId ? "Save product" : "Create product"}
                      onCancel={() => setShowProductWizard(false)}
                      onConfirm={async () => {
                        const fd = new FormData();
                        Object.entries(productForm).forEach(([k, v]) => { if (k !== "category" || v) fd.append(k, v); });
                        const saved = (editingProductId
                          ? await api.updateProduct(editingProductId, fd)
                          : await api.createProduct(fd)) as unknown as Row;
                        const pid = Number(saved.id);
                        for (const up of productUploads) {
                          const ifd = new FormData();
                          if (up.file) ifd.append("file", up.file);
                          if (up.url) { ifd.append("external_url", up.url); ifd.append("cloudinary_public_id", ""); }
                          await api.uploadProductImage(pid, ifd);
                        }
                        setShowProductWizard(false);
                        setEditingProductId(null);
                        void load();
                      }}
                      steps={[
                        { key: "details", title: "Details", validate: () => (!productForm.name.trim() ? "Enter a product name." : !productForm.price_ksh ? "Enter a price." : null),
                          render: () => (<>
                            <label>Name *<input value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} /></label>
                            <label>Slug *<input value={productForm.slug} onChange={(e) => setProductForm({ ...productForm, slug: e.target.value })} /></label>
                            <label>Description<textarea rows={3} value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} /></label>
                            <label>Category
                              <select value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}>
                                <option value="">Uncategorised</option>
                                {shopCategories.map((c) => <option key={String(c.id)} value={String(c.id)}>{cell(c.name)}</option>)}
                              </select>
                            </label>
                          </>) },
                        { key: "pricing", title: "Price & stock",
                          render: () => (<>
                            <label>Price (KES) *<input type="number" value={productForm.price_ksh} onChange={(e) => setProductForm({ ...productForm, price_ksh: e.target.value })} /></label>
                            <label>Stock (0 = untracked)<input type="number" value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} /></label>
                          </>) },
                        { key: "images", title: "Pictures",
                          render: () => (<>
                            <MediaUploader multiple accept="image/*" onReady={(r) => setProductUploads((u) => [...u, r])} />
                            <p className="muted">{productUploads.length} image(s) queued — the first becomes the cover in the shop grid.</p>
                            {editingProductId && (
                              <div>
                                <h4>Current images</h4>
                                {(((shopProducts.find((x) => Number(x.id) === editingProductId)?.images as Row[] | undefined) ?? []).map((img) => (
                                  <div key={String(img.id)} className="thread-msg">
                                    <span>{cell(img.external_url || img.file || "image")}</span>{" "}
                                    <button type="button" className="btn small" onClick={() => void act("Product image deleted", async () => {
                                      await api.deleteProductImage(editingProductId, Number(img.id));
                                    })}>Delete</button>
                                  </div>
                                )))}
                              </div>
                            )}
                          </>) },
                      ]}
                      review={() => (
                        <div className="form-card">
                          <p><strong>{productForm.name}</strong> · KES {Number(productForm.price_ksh || 0).toLocaleString()}</p>
                          <p className="muted">Stock: {productForm.stock || 0} · Images: {productUploads.length}</p>
                        </div>
                      )}
                    />
                  )}
                  <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/shop/products/" searchPlaceholder="Search products…"
                    columns={[
                      { key: "name", label: "Name" }, { key: "price_ksh", label: "Price" },
                      { key: "stock", label: "Stock" }, { key: "category_name", label: "Category" },
                      { key: "avg_rating", label: "Rating" }, { key: "is_active", label: "Active" },
                      { key: "actions", label: "", render: (pr) => (
                        <button type="button" className="btn small" onClick={() => {
                          setEditingProductId(Number(pr.id));
                          setProductForm({ name: String(pr.name ?? ""), slug: String(pr.slug ?? ""), description: String(pr.description ?? ""), price_ksh: String(pr.price_ksh ?? ""), stock: String(pr.stock ?? 0), category: pr.category ? String(pr.category) : "" });
                          setShowProductWizard(true);
                        }}>Edit</button>
                      ) },
                    ]} />
                </>
              )}

              {shopTab === "orders" && (
                <>
                  <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/shop/orders/" searchPlaceholder="Search orders…"
                    columns={[
                      { key: "reference", label: "Reference" }, { key: "product_name", label: "Product" },
                      { key: "bundle_name", label: "Bundle" }, { key: "amount_ksh", label: "Amount" },
                      { key: "status", label: "Status" },
                      { key: "actions", label: "", render: (o) => (
                        <button type="button" className="btn small" onClick={() => {
                          setSelectedOrder(o); setOrderStatus(String(o.status ?? "processing"));
                          setOrderCarrier(String(o.shipment_carrier ?? "")); setOrderTracking(String(o.shipment_tracking_code ?? ""));
                        }}>Manage</button>
                      ) },
                    ]} />
                  {selectedOrder && (
                    <div className="form-card">
                      <h3>Order {String(selectedOrder.reference)}</h3>
                      <label>Status
                        <select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}>
                          {["pending_payment", "paid", "processing", "shipped", "delivered", "fulfilled", "cancelled", "failed"].map((s) => <option key={s}>{s}</option>)}
                        </select>
                      </label>
                      <label>Carrier<input value={orderCarrier} onChange={(e) => setOrderCarrier(e.target.value)} /></label>
                      <label>Tracking code<input value={orderTracking} onChange={(e) => setOrderTracking(e.target.value)} /></label>
                      <label>Message to buyer<textarea rows={2} value={orderMessage} onChange={(e) => setOrderMessage(e.target.value)} placeholder="e.g. Your order shipped today — arriving Thursday." /></label>
                      <div className="cta-row">
                        <button type="button" className="btn" onClick={() => void act("Order updated", async () => {
                          await api.updateOrder(Number(selectedOrder.id), { status: orderStatus, shipment_carrier: orderCarrier, shipment_tracking_code: orderTracking });
                        })}>Save status</button>
                        <button type="button" className="btn primary" onClick={() => void act("Buyer notified (email + SMS)", () => api.notifyOrder(Number(selectedOrder.id), orderMessage))}>Send buyer message</button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {shopTab === "discounts" && (
                <>
                  <form onSubmit={(ev) => { ev.preventDefault(); void act("Discount created", () => api.createDiscount({ ...discountForm, value: Number(discountForm.value), min_spend_ksh: Number(discountForm.min_spend_ksh || 0) })); }} className="form-card">
                    <h3>New discount / offer code</h3>
                    <label>Code<input value={discountForm.code} onChange={(e) => setDiscountForm({ ...discountForm, code: e.target.value.toUpperCase() })} required placeholder="WELCOME10" /></label>
                    <label>Kind<select value={discountForm.kind} onChange={(e) => setDiscountForm({ ...discountForm, kind: e.target.value })}>
                      <option value="percent">Percent off</option><option value="fixed">Fixed KES off</option>
                    </select></label>
                    <label>Value<input type="number" required value={discountForm.value} onChange={(e) => setDiscountForm({ ...discountForm, value: e.target.value })} /></label>
                    <label>Minimum spend (KES)<input type="number" value={discountForm.min_spend_ksh} onChange={(e) => setDiscountForm({ ...discountForm, min_spend_ksh: e.target.value })} /></label>
                    <button type="submit" className="btn primary">Create discount</button>
                  </form>
                  <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/shop/discounts/" columns={[
                    { key: "code", label: "Code" }, { key: "kind", label: "Kind" }, { key: "value", label: "Value" },
                    { key: "used_count", label: "Used" }, { key: "is_active", label: "Active" },
                  ]} />
                  <form onSubmit={(ev) => { ev.preventDefault(); void act("Bundle created", () => api.createBundle({
                    name: bundleForm.name, slug: bundleForm.slug,
                    price_ksh: bundleForm.price_ksh ? Number(bundleForm.price_ksh) : null,
                    items: bundleItems.map((id) => ({ product: id, quantity: 1 })),
                  })); }} className="form-card">
                    <h3>New product bundle / package</h3>
                    <label>Name<input value={bundleForm.name} onChange={(e) => setBundleForm({ ...bundleForm, name: e.target.value })} required /></label>
                    <label>Slug<input value={bundleForm.slug} onChange={(e) => setBundleForm({ ...bundleForm, slug: e.target.value })} required /></label>
                    <label>Bundle price (blank = sum of items)<input type="number" value={bundleForm.price_ksh} onChange={(e) => setBundleForm({ ...bundleForm, price_ksh: e.target.value })} /></label>
                    <fieldset>
                      <legend>Products in bundle</legend>
                      {shopProducts.map((pr) => (
                        <label key={String(pr.id)} className="check">
                          <input type="checkbox" checked={bundleItems.includes(Number(pr.id))}
                            onChange={(e) => setBundleItems(e.target.checked ? [...bundleItems, Number(pr.id)] : bundleItems.filter((x) => x !== Number(pr.id)))} />
                          {cell(pr.name)} — KES {cell(pr.price_ksh)}
                        </label>
                      ))}
                    </fieldset>
                    <button type="submit" className="btn primary">Create bundle</button>
                  </form>
                  <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/shop/bundles/" columns={[
                    { key: "name", label: "Bundle" }, { key: "slug", label: "Slug" },
                    { key: "price_ksh", label: "Price" }, { key: "is_active", label: "Active" },
                  ]} />
                </>
              )}

              {shopTab === "reviews" && (
                <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/shop/reviews/" searchPlaceholder="Search reviews…"
                  columns={[
                    { key: "author_name", label: "Author" }, { key: "rating", label: "★" },
                    { key: "comment", label: "Review" }, { key: "is_verified_purchase", label: "Verified" },
                    { key: "is_published", label: "Published" },
                    { key: "actions", label: "", render: (rv) => (
                      <button type="button" className="btn small" onClick={() => void act("Review updated", () => api.updateReview(Number(rv.id), { is_published: !(rv.is_published as boolean) }))}>
                        {rv.is_published ? "Hide" : "Publish"}
                      </button>
                    ) },
                  ]} />
              )}
            </>
          )}

          {section === "enquiries" && (
            <>
              <h1>Inbox</h1>
              <p className="muted">Website form submissions and inbound mailbox messages are tracked separately.</p>
              <div className="card-grid">
                <article><h2>Website queries</h2><p className="big">{enquiries.filter((e) => e.status === "new").length} new</p><p className="muted">{enquiries.length} loaded</p></article>
                <article><h2>Email inbox</h2><p className="big">{inboundEmails.filter((e) => e.status === "new").length} new</p><p className="muted">{inboundEmails.length} loaded</p></article>
              </div>
              <div className="inbox-tabs" role="tablist" aria-label="Inbox source">
                <button className={queryTab === "website" ? "active" : ""} onClick={() => setQueryTab("website")}>Website queries <span>{enquiries.filter((e) => e.status === "new").length}</span></button>
                <button className={queryTab === "email" ? "active" : ""} onClick={() => setQueryTab("email")}>Email <span>{inboundEmails.filter((e) => e.status === "new").length}</span></button>
              </div>
              {inboxThread && (
                <div className="form-card thread-panel">
                  <div className="mail-card-head">
                    <h3>{cell(inboxThread.subject || inboxThread.sender || inboxThread.name)} — thread</h3>
                    <button type="button" className="btn small" onClick={() => setInboxThread(null)}>Close</button>
                  </div>
                  <p className="muted">{cell(inboxThread.message || inboxThread.body)}</p>
                  {Array.isArray(inboxThread.thread_messages) && (inboxThread.thread_messages as Row[]).map((m) => (
                    <div key={String(m.id)} className="thread-msg">
                      <strong>{cell(m.author_name)} · {cell(m.channel)}</strong>
                      <p>{cell(m.body)}</p>
                    </div>
                  ))}
                  <label>Start from a saved response
                    <select value="" onChange={(e) => {
                      const tpl = canned.find((c) => String(c.id) === e.target.value);
                      if (tpl) { setReplyBody(String(tpl.body ?? "")); setReplySubject(String(tpl.subject ?? "")); }
                    }}>
                      <option value="">Choose a template…</option>
                      {canned.map((c) => <option key={String(c.id)} value={String(c.id)}>{cell(c.title)}</option>)}
                    </select>
                  </label>
                  <label>Channel
                    <select value={replyChannel} onChange={(e) => setReplyChannel(e.target.value)}>
                      <option value="email">Email reply</option><option value="sms">SMS reply</option><option value="internal">Internal note only</option>
                    </select>
                  </label>
                  {replyChannel === "email" && (
                    <label>Subject<input value={replySubject} onChange={(e) => setReplySubject(e.target.value)} placeholder="Re: …" /></label>
                  )}
                  <label>Reply<textarea rows={4} value={replyBody} onChange={(e) => setReplyBody(e.target.value)} /></label>
                  <div className="cta-row">
                    <button type="button" className="btn primary" onClick={() => void act("Reply sent", async () => {
                      if (inboxKind === "website") await api.replyEnquiry(Number(inboxThread.id), { body: replyBody, channel: replyChannel, subject: replySubject });
                      else await api.replyInbound(Number(inboxThread.id), { body: replyBody, channel: replyChannel, subject: replySubject });
                      setReplyBody(""); setReplySubject("");
                    })}>Send reply</button>
                    <button type="button" className="btn" onClick={() => {
                      const title = window.prompt("Save this reply as a canned response titled:");
                      if (title) void act("Canned response saved", () => api.createCanned({ title, subject: replySubject, body: replyBody, mailbox: String(inboxThread.mailbox ?? "general") }));
                    }}>Save as canned response</button>
                  </div>
                  <label>Assign to
                    <select value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                      <option value="">Unassigned</option>
                      {staffUsers.map((u) => <option key={String(u.id)} value={String(u.id)}>{cell(u.name || u.username)} ({cell(u.email)})</option>)}
                    </select>
                  </label>
                  <button type="button" className="btn small" onClick={() => void act("Assigned", async () => {
                    if (inboxKind === "website") await api.updateEnquiry(Number(inboxThread.id), { assigned_to: assignTo ? Number(assignTo) : null });
                    else await api.updateInbound(Number(inboxThread.id), { assigned_to: assignTo ? Number(assignTo) : null });
                  })}>Save assignment</button>
                  <p className="muted">Mailbox: {cell(inboxThread.mailbox ?? "general")} · only roles with access to this mailbox can reply.</p>
                </div>
              )}
              {queryTab === "website" ? <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/content/enquiries/" searchPlaceholder="Search enquiries…"
                columns={[
                  { key: "type", label: "Type" }, { key: "name", label: "Name" }, { key: "email", label: "Email" },
                  { key: "subject", label: "Subject" }, { key: "mailbox", label: "Mailbox" }, { key: "status", label: "Status" },
                  { key: "actions", label: "", render: (e) => (
                    <button type="button" className="btn small" onClick={() => { setInboxThread(e); setInboxKind("website"); }}>Open thread</button>
                  ) },
                ]} /> : <div className="mail-list">
                {inboundEmails.length ? inboundEmails.map((mail) => <article className="mail-card" key={String(mail.id)}>
                  <div className="mail-card-head"><div><strong>{cell(mail.sender_name || mail.sender)}</strong><span>{cell(mail.sender)}</span></div><time>{cell(mail.received_at)}</time></div>
                  <h3>{cell(mail.subject || "(no subject)")}</h3><p>{cell(mail.body)}</p>
                  <button className="btn small" onClick={() => void act("Email updated", () => api.updateInboundEmail(Number(mail.id), mail.status === "handled" ? "new" : "handled"))}>{mail.status === "handled" ? "Reopen" : "Mark handled"}</button>{" "}
                  <button className="btn small primary" onClick={() => { setInboxThread(mail); setInboxKind("email"); setReplySubject(`Re: ${String(mail.subject ?? "")}`); }}>Reply / thread</button>
                </article>) : <div className="form-card"><h3>No inbound email messages yet</h3><p>Configure your mail provider to forward messages to <code>/api/content/email-ingest/</code> with the <code>X-AIK-Inbound-Secret</code> header. Duplicate provider message IDs are safely ignored.</p></div>}
              </div>}
            </>
          )}

          {section === "notifications" && (
            <>
              <h1>Notifications</h1>
              {notifStats && (
                <div className="chart-grid">
                  <section className="chart-card"><h2>Delivery status</h2>
                    <Donut segments={Object.entries((notifStats.by_status as Record<string, number> | undefined) ?? {}).map(([label, value]) => ({ label, value: Number(value) }))} />
                    <p className="muted">Delivery rate: {String(notifStats.delivery_rate_pct ?? 0)}% sent</p></section>
                  <section className="chart-card"><h2>Top templates</h2>
                    <BarList items={((notifStats.by_template as Row[] | undefined) ?? []).map((r) => ({ label: `${String(r.template_key)} (${String(r.channel)})`, value: Number(r.n) }))} /></section>
                </div>
              )}
              <form onSubmit={(ev) => { ev.preventDefault(); void act("Template saved", () => api.createTemplate(templateForm)); }} className="form-card">
                <h3>Message template</h3>
                <label>Key (unique)<input value={templateForm.key} onChange={(e) => setTemplateForm({ ...templateForm, key: e.target.value })} required placeholder="order_shipped" /></label>
                <label>Name<input value={templateForm.name} onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })} required /></label>
                <label>Channel<select value={templateForm.channel} onChange={(e) => setTemplateForm({ ...templateForm, channel: e.target.value })}>
                  <option value="email">Email</option><option value="sms">SMS</option>
                </select></label>
                <label>Subject<input value={templateForm.subject} onChange={(e) => setTemplateForm({ ...templateForm, subject: e.target.value })} /></label>
                <label>Body (placeholders like {`{{name}}`} are substituted at send time)<textarea rows={4} value={templateForm.body} onChange={(e) => setTemplateForm({ ...templateForm, body: e.target.value })} required /></label>
                <button type="submit" className="btn primary">Save template</button>
              </form>
              <label>Test recipient (email or phone)<input value={testRecipient} onChange={(e) => setTestRecipient(e.target.value)} placeholder="you@example.com" /></label>
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/notifications/templates/" searchPlaceholder="Search templates…"
                columns={[
                  { key: "key", label: "Key" }, { key: "name", label: "Name" }, { key: "channel", label: "Channel" },
                  { key: "is_active", label: "Active" },
                  { key: "actions", label: "", render: (tpl) => (
                    <button type="button" className="btn small" disabled={!testRecipient}
                      onClick={() => void act("Test message queued", () => api.testTemplate(Number(tpl.id), testRecipient))}>Send test</button>
                  ) },
                ]} />
              <h2>Outbox</h2>
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/notifications/" searchPlaceholder="Search recipient…"
                columns={[
                  { key: "channel", label: "Channel" }, { key: "recipient", label: "Recipient" },
                  { key: "subject", label: "Subject" }, { key: "template_key", label: "Template" },
                  { key: "status", label: "Status" }, { key: "created_at", label: "Sent" },
                ]} />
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
              <div className="chart-grid">
                <section className="chart-card"><h2>Staff by role</h2>
                  <BarList items={Object.entries(staffUsers.reduce((acc: Record<string, number>, u) => {
                    ((u.roles as string[] | undefined) ?? []).forEach((r) => { acc[r] = (acc[r] ?? 0) + 1; });
                    return acc;
                  }, {})).map(([label, value]) => ({ label, value: Number(value) }))} /></section>
              </div>
              <h2>Current staff</h2>
              {staffUsers.length ? <div className="staff-directory">{staffUsers.map((person) => <article key={String(person.id)} className="staff-person">
                <div className="staff-person-avatar">{String(person.name || person.username || "S").slice(0, 1).toUpperCase()}</div>
                <div className="staff-person-info"><strong>{cell(person.name || person.username)}</strong><span>{cell(person.email)}</span><small>{person.active ? "Active" : "Access paused"}</small></div>
                <label>Role<select value={String((person.roles as string[] | undefined)?.[0] ?? "")} onChange={(ev) => void act("Staff role updated", () => api.updateStaff({ id: person.id, role: ev.target.value }))}>{staffRoles.map((role) => <option key={role}>{role}</option>)}</select></label>
                <button className="btn small" onClick={() => void act(person.active ? "Staff access paused" : "Staff access restored", () => api.updateStaff({ id: person.id, active: !person.active }))}>{person.active ? "Pause access" : "Restore access"}</button>
              </article>)}</div> : <div className="form-card"><p>Staff directory is only visible to AIK Super Admins.</p></div>}
              <section className="form-card">
                <h2>Role permission builder</h2>
                <p className="muted">Tap toggles per service and action. Saving compiles the matrix onto the role's Django permissions and takes effect immediately.</p>
                <label>Role name
                  <input value={roleName} onChange={(e) => setRoleName(e.target.value)} list="role-names" placeholder="e.g. Media Manager" />
                  <datalist id="role-names">{rolePolicies.map((r) => <option key={String(r.id)} value={String(r.name)} />)}</datalist>
                </label>
                {Object.entries(roleCatalog).map(([service, actions]) => (
                  <fieldset key={service} className="role-matrix-service">
                    <legend>{service}</legend>
                    {actions.map((action) => (
                      <label key={action} className="check role-toggle">
                        <input type="checkbox"
                          checked={Boolean(roleMatrix[service]?.[action])}
                          onChange={(e) => setRoleMatrix((m) => ({ ...m, [service]: { ...(m[service] ?? {}), [action]: e.target.checked } }))} />
                        {action}
                      </label>
                    ))}
                  </fieldset>
                ))}
                <button type="button" className="btn primary" onClick={() => void act(`Role ${roleName} saved`, () => api.saveRolePolicy({ name: roleName, matrix: roleMatrix }))}>
                  Save role policy
                </button>
                <GenericTable rows={rolePolicies} cols={["name", "description"]} />
              </section>
              <h2>Invitations</h2><GenericTable rows={staffInvites} cols={["email", "role", "expires_at", "accepted_at"]} />
            </>
          )}

          {section === "security" && (
            <>
              <h1>Sign-in &amp; security</h1>
              <p className="muted">How you prove it&apos;s you, what protects the account, and what has happened on it.</p>

              <div className="security-status-strip" role="status">
                <span className={securityState?.totp_enabled ? "sec-chip ok" : "sec-chip warn"}>
                  Authenticator {securityState?.totp_enabled ? "on" : "off"}
                </span>
                <span className={securityState?.email_verified ? "sec-chip ok" : "sec-chip warn"}>
                  Email code {securityState?.email_verified ? "ready" : "no email"}
                </span>
                <span className="sec-chip">Backup codes {cell(securityState?.backup_codes_remaining)}</span>
                <span className={providers?.google_oauth_configured ? "sec-chip ok" : "sec-chip"}>
                  Google {providers?.google_oauth_configured ? "available" : "not configured"}
                </span>
                <span className={securityState?.must_reset_password ? "sec-chip warn" : "sec-chip ok"}>
                  Password {securityState?.must_reset_password ? "needs setting" : "set"}
                </span>
              </div>

              {Boolean(securityState?.must_setup_2fa) && (
                <p className="error" role="alert">
                  Mandatory setup: confirm your email (done at first sign-in) and enable the authenticator app below to unlock the portal.
                </p>
              )}

              <h2>Ways to sign in</h2>
              <div className="security-grid">
                <article className="security-card">
                  <span className="security-mark">G</span>
                  <h3>Google</h3>
                  <p>
                    Use <strong>Continue with Google</strong> on the sign-in page with the Google
                    account that matches your AIK staff email. Google proves who you are; an email
                    code or authenticator still confirms it.
                  </p>
                  <strong className={providers?.google_oauth_configured ? "security-enabled" : "security-disabled"}>
                    {providers?.google_oauth_configured
                      ? "Available on the sign-in page"
                      : "Unavailable until AIK IT configures Google OAuth"}
                  </strong>
                </article>
                <article className="security-card">
                  <span className="security-mark">✉</span>
                  <h3>Email one-time code</h3>
                  <p>
                    After each password or Google sign-in we email a 6-digit code to{" "}
                    <strong>{String(securityState?.email ?? "") || "your AIK email"}</strong> until an
                    authenticator is enabled. Codes expire in 10 minutes and can&apos;t be reused.
                  </p>
                  <strong className="security-enabled">
                    {securityState?.email_verified ? "Email on file" : "Add an email address to your account"}
                  </strong>
                </article>
                <article className="security-card">
                  <span className="security-mark">🔑</span>
                  <h3>Password</h3>
                  <p>Never shown to anyone, including admins. Change it here with a code sent to your email.</p>
                  {!pwOpen ? (
                    <button className="btn small" onClick={() => {
                      setPwOpen(true); setPwMsg(""); setPwErr("");
                      void api.requestPasswordReset(String(securityState?.email ?? ""))
                        .then((r) => setPwMsg(r.message))
                        .catch((err) => setPwMsg(err instanceof Error ? err.message : "Could not send the code."));
                    }}>Change my password</button>
                  ) : (
                    <div className="pw-change">
                      <p className="status" role="status">{pwMsg}</p>
                      <label>Code from your email<input inputMode="numeric" maxLength={6} value={pwCode} onChange={(ev) => setPwCode(ev.target.value.replace(/\D/g, ""))} /></label>
                      <PasswordField label="New password" value={pwNew} onChange={setPwNew} autoComplete="new-password" minLength={12} />
                      <PasswordStrength password={pwNew} username={String(securityState?.username ?? "")} email={String(securityState?.email ?? "")} />
                      <PasswordField label="Confirm new password" value={pwConfirm} onChange={setPwConfirm} autoComplete="new-password" minLength={12} />
                      {pwConfirm && pwNew !== pwConfirm && <p className="error">Passwords do not match.</p>}
                      {pwErr && <p className="error" role="alert">{pwErr}</p>}
                      <div className="cta-row">
                        <button className="btn small primary" onClick={async () => {
                          setPwErr("");
                          if (pwNew !== pwConfirm) { setPwErr("Passwords do not match."); return; }
                          try {
                            await api.confirmPasswordReset(String(securityState?.email ?? ""), pwCode, pwNew);
                            setToken(null); setLoggedIn(false); setPwOpen(false);
                          } catch (err) {
                            setPwErr(err instanceof Error ? err.message : "Could not change the password.");
                          }
                        }}>Save password</button>
                        <button className="btn small" onClick={() => setPwOpen(false)}>Cancel</button>
                      </div>
                    </div>
                  )}
                </article>
              </div>

              <h2>Two-step verification</h2>
              <div className="security-grid">
                <article className="security-card">
                  <span className="security-mark">◈</span>
                  <h3>Authenticator app</h3>
                  <p>Use a TOTP authenticator (Google Authenticator, 1Password, Microsoft Authenticator…) as your second factor.</p>
                  <strong className={securityState?.totp_enabled ? "security-enabled" : "security-disabled"}>
                    {securityState?.totp_enabled ? "Two-step verification enabled" : "Not enabled"}
                  </strong>
                  {!securityState?.totp_enabled ? <>
                    {!totpSecret ? <button className="btn primary" onClick={() => void api.staffSecurity({ action: "setup" }).then((res) => { setTotpSecret(String(res.secret)); setTotpUrl(String(res.otpauth_url ?? "")); }).catch((err) => setError(err.message))}>Set up authenticator</button> : <div className="totp-setup"><p>Scan this QR code with your authenticator app:</p>{totpUrl && <div className="totp-qr small"><QRCodeSVG value={totpUrl} size={180} /></div>}<p>Or enter this key manually:</p><code>{totpSecret}</code><label>6-digit code<input inputMode="numeric" maxLength={6} value={totpCode} onChange={(ev) => setTotpCode(ev.target.value.replace(/\D/g, ""))} /></label><button className="btn primary" onClick={() => void api.staffSecurity({ action: "confirm", code: totpCode }).then((res) => { setSecurityState(res); setBackupCodes(Array.isArray(res.backup_codes) ? (res.backup_codes as string[]) : []); setTotpSecret(""); setTotpCode(""); }).catch((err) => setError(err.message))}>Verify and enable</button></div>}
                  </> : <div className="totp-setup"><label>Current authenticator code<input inputMode="numeric" maxLength={6} value={totpCode} onChange={(ev) => setTotpCode(ev.target.value.replace(/\D/g, ""))} /></label><button className="btn" onClick={() => void api.staffSecurity({ action: "disable", code: totpCode }).then((res) => { setSecurityState(res); setTotpCode(""); }).catch((err) => setError(err.message))}>Turn off authenticator</button></div>}
                </article>
                <article className="security-card">
                  <span className="security-mark">🛟</span>
                  <h3>Backup codes</h3>
                  <p>{cell(securityState?.backup_codes_remaining)} unused code(s). Each works once if you lose your authenticator.</p>
                  {backupCodes.length > 0 && (
                    <>
                      <p className="muted">Save these now — they won&apos;t be shown again:</p>
                      <code className="backup-codes">{backupCodes.join("  ")}</code>
                      <button className="btn small" onClick={() => setBackupCodes([])}>I&apos;ve saved them</button>
                    </>
                  )}
                </article>
              </div>

              <h2>This session</h2>
              <div className="security-grid">
                <article className="security-card">
                  <span className="security-mark">📱</span>
                  <h3>Devices signed in</h3>
                  <p>Rotating your token signs other devices out; signing out here ends this session.</p>
                  <div className="cta-row">
                    <button className="btn small" onClick={async () => {
                      try {
                        const res = await api.rotateToken();
                        setToken(res.token);
                        setNotice("Token rotated — other devices are signed out.");
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Rotation failed.");
                      }
                    }}>Rotate token</button>
                    <button className="btn small danger" onClick={() => { void api.logout().catch(() => undefined); setToken(null); setLoggedIn(false); }}>Sign out</button>
                  </div>
                </article>
              </div>

              <h2>Recent security activity</h2>
              <GenericTable rows={auditRows} cols={["action", "detail", "username", "created_at"]} />
            </>
          )}

          {section === "pages" && (
            <>
              <h1>Pages &amp; hero</h1>
              <p className="muted">Edit what visitors see: homepage hero carousel slides and page sections. Changes apply without a deployment; drafts stay hidden until published.</p>

              <h2>Hero slides</h2>
              <form onSubmit={(ev) => { ev.preventDefault(); void act("Hero slide created", () => api.createHeroSlide({ ...heroForm, sort_order: Number(heroForm.sort_order || 1), video_url: heroForm.video_url || undefined })); }} className="form-card">
                <label>Eyebrow<input value={heroForm.eyebrow} onChange={(e) => setHeroForm({ ...heroForm, eyebrow: e.target.value })} /></label>
                <label>Title<input value={heroForm.title} onChange={(e) => setHeroForm({ ...heroForm, title: e.target.value })} required /></label>
                <label>Text<textarea rows={2} value={heroForm.text} onChange={(e) => setHeroForm({ ...heroForm, text: e.target.value })} /></label>
                <label>Image URL<input value={heroForm.image_url} onChange={(e) => setHeroForm({ ...heroForm, image_url: e.target.value })} /></label>
                <label>Video URL (mp4 or embed)<input value={heroForm.video_url} onChange={(e) => setHeroForm({ ...heroForm, video_url: e.target.value })} /></label>
                <div className="editor-row">
                  <label>Button label<input value={heroForm.cta_label} onChange={(e) => setHeroForm({ ...heroForm, cta_label: e.target.value })} /></label>
                  <label>Button link<input value={heroForm.cta_url} onChange={(e) => setHeroForm({ ...heroForm, cta_url: e.target.value })} placeholder="/join" /></label>
                </div>
                <label>Order<input type="number" value={heroForm.sort_order} onChange={(e) => setHeroForm({ ...heroForm, sort_order: e.target.value })} /></label>
                <button type="submit" className="btn primary">Add hero slide</button>
              </form>
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/content/hero-slides/" columns={[
                { key: "title", label: "Title" }, { key: "eyebrow", label: "Eyebrow" },
                { key: "sort_order", label: "Order" }, { key: "is_active", label: "Active" },
              ]} />

              <h2>Page sections</h2>
              <form onSubmit={(ev) => {
                ev.preventDefault();
                void act(editingSectionId ? "Section updated" : "Section created", async () => {
                  if (editingSectionId) await api.updatePageSection(editingSectionId, sectionForm);
                  else await api.createPageSection(sectionForm);
                  setEditingSectionId(null);
                });
              }} className="form-card">
                <div className="editor-row">
                  <label>Page
                    <select value={sectionForm.page_key} onChange={(e) => setSectionForm({ ...sectionForm, page_key: e.target.value })}>
                      <option value="home">Home</option><option value="about">About / Philosophy</option>
                      <option value="events">Events</option><option value="petitions">Petitions</option>
                      <option value="media">Media Library</option><option value="resources">Resources</option>
                      <option value="shop">Shop</option><option value="news">News &amp; Blog</option>
                      <option value="donate">Donate</option><option value="join">Join</option><option value="contact">Contact</option>
                    </select>
                  </label>
                  <label>Section key<input value={sectionForm.section_key} onChange={(e) => setSectionForm({ ...sectionForm, section_key: e.target.value })} required placeholder="philosophy-strip" /></label>
                </div>
                <label>Heading<input value={sectionForm.heading} onChange={(e) => setSectionForm({ ...sectionForm, heading: e.target.value })} /></label>
                <label>Body (markdown)<textarea rows={6} value={sectionForm.body} onChange={(e) => setSectionForm({ ...sectionForm, body: e.target.value })} /></label>
                <label>Image URL<input value={sectionForm.image_url} onChange={(e) => setSectionForm({ ...sectionForm, image_url: e.target.value })} /></label>
                <label>Order<input type="number" value={sectionForm.sort_order} onChange={(e) => setSectionForm({ ...sectionForm, sort_order: e.target.value })} /></label>
                <label className="check"><input type="checkbox" checked={sectionForm.is_draft} onChange={(e) => setSectionForm({ ...sectionForm, is_draft: e.target.checked })} /> Draft (hidden from public site)</label>
                <button type="submit" className="btn primary">{editingSectionId ? "Save section" : "Create section"}</button>
                {editingSectionId && <button type="button" className="btn" onClick={() => setEditingSectionId(null)}>Cancel edit</button>}
              </form>
              <DataTable<Row> reloadKey={String(refreshTick)} fetchPath="/api/content/page-sections/" searchPlaceholder="Search sections…"
                columns={[
                  { key: "page_key", label: "Page" }, { key: "section_key", label: "Section" },
                  { key: "heading", label: "Heading" }, { key: "is_draft", label: "Draft" },
                  { key: "is_active", label: "Active" },
                  { key: "actions", label: "", render: (s) => (
                    <><button type="button" className="btn small" onClick={() => {
                      setEditingSectionId(Number(s.id));
                      setSectionForm({ page_key: String(s.page_key), section_key: String(s.section_key), heading: String(s.heading ?? ""), body: String(s.body ?? ""), image_url: String(s.image_url ?? ""), sort_order: String(s.sort_order ?? 1), is_draft: Boolean(s.is_draft) });
                    }}>Edit</button>{" "}
                    <button type="button" className="btn small" onClick={() => void act("Section visibility updated", () => api.updatePageSection(Number(s.id), { is_draft: !(s.is_draft as boolean), is_active: true }))}>
                      {s.is_draft ? "Publish" : "Make draft"}
                    </button></>
                  ) },
                ]} />
              <p><a className="btn" href="/" target="_blank" rel="noreferrer">↗ Preview homepage</a></p>
            </>
          )}

          {section === "profile" && (
            <>
              <h1>My Profile</h1>
              <p className="muted">Update the details shown across the portal. Email changes apply to sign-in immediately — use a mailbox you control.</p>
              <ProfilePanel onSaved={() => void load()} />
            </>
          )}

          {section === "settings" && (
            <>
              <h1>Settings &amp; providers</h1>
              <GenericTable rows={providers ? [providers] : []} cols={["email_backend", "default_from_email", "sms_provider", "sms_sender_id", "sms_available", "google_oauth_configured", "inbound_email_configured"]} />
              <div className="cta-row">
                <button type="button" className="btn small" onClick={() => void api.exportCsv("/api/auth/staff/backup-export/", "aik-backup.json")}>
                  Download full backup (JSON, Super Admin)
                </button>
              </div>
              {systemInfo && (
                <section className="form-card">
                  <h3>System</h3>
                  <GenericTable rows={[systemInfo]} cols={["version", "django", "database", "migrations_applied", "debug"]} />
                  <p className="muted">Services: {Array.isArray(systemInfo.services) ? (systemInfo.services as string[]).join(", ") : ""}</p>
                </section>
              )}
              <section className="form-card">
                <h3>Provider tests</h3>
                <div className="cta-row">
                  <button type="button" className="btn small" onClick={() => void act("Test email queued", async () => { await api.providerTest("email"); })}>Email me a test</button>
                  <button type="button" className="btn small" onClick={() => void act("Daraja check", async () => { const r = await api.providerTest("daraja"); setProviderMsg(JSON.stringify(r)); })}>Check Daraja</button>
                  <button type="button" className="btn small" onClick={() => void act("Cloudinary check", async () => { const r = await api.providerTest("cloudinary"); setProviderMsg(JSON.stringify(r)); })}>Check Cloudinary</button>
                </div>
                <label>SMS test phone<input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="07…" /></label>
                <button type="button" className="btn small" onClick={() => void act("Test SMS queued", async () => { await api.providerTest("sms", testPhone); })}>Send test SMS</button>
                {providerMsg && <p className="muted">{providerMsg}</p>}
              </section>
              <section className="form-card">
                <h3>Feature toggles (public site)</h3>
                {Object.keys(toggles).length === 0 && <p className="muted">Loading toggles…</p>}
                {Object.entries(toggles).map(([key, raw]) => {
                  const on = raw && typeof raw === "object" ? Boolean((raw as Row).value) : Boolean(raw);
                  return (
                    <label key={key} className="check">
                      <input type="checkbox" checked={on}
                        onChange={(e) => setToggles((t) => ({ ...t, [key]: { value: e.target.checked } as unknown as boolean }))} />
                      {key.replace(/_/g, " ")}
                    </label>
                  );
                })}
                <button type="button" className="btn primary" onClick={() => void act("Settings saved", async () => {
                  const plain: Record<string, boolean> = {};
                  Object.entries(toggles).forEach(([k, v]) => { plain[k] = v && typeof v === "object" ? Boolean((v as Row).value) : Boolean(v); });
                  await api.saveSiteToggles(plain);
                })}>Save feature toggles</button>
              </section>
              <section className="form-card">
                <h3>Quick links &amp; operations</h3>
                <ul>
                  <li><a href="https://www.atheistsinkenya.org/wp-admin/" target="_blank" rel="noreferrer">Legacy WordPress admin (while migrating)</a></li>
                  <li>Seed data: <code>docker compose exec api python manage.py seed_roles</code> · <code>seed_funds</code></li>
                  <li>Jobs: <code>send_event_reminders</code> (hourly), <code>send_renewal_reminders</code> (daily), <code>weekly_digest</code>, <code>monthly_report</code>, <code>generate_recurring_events</code></li>
                </ul>
              </section>
            </>
          )}
          {section === "chat" && (
            <>
              <h1>Team chat</h1>
              <p className="muted">Staff-only coordination: team channel and direct messages, in realtime.</p>
              <ChatPanel />
            </>
          )}
        </section>
      </div>
    </main>
  );
}

/** Team chat: team channel + staff DMs over WebSocket (REST fallback poll). */

function ChatPanel() {
  const [conversations, setConversations] = useState<Row[]>([]);
  const [meId, setMeId] = useState<number | null>(null);
  const [active, setActive] = useState("team");
  const [messages, setMessages] = useState<Row[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draft = drafts[active] ?? "";
  const setDraft = (v: string) => setDrafts((d) => ({ ...d, [active]: v }));
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState<Row | null>(null);
  const [forwardFor, setForwardFor] = useState<Row | null>(null);
  const [attach, setAttach] = useState<{ file?: File; url?: string; name: string } | null>(null);
  const [showUploader, setShowUploader] = useState(false);
  const [typingUser, setTypingUser] = useState("");
  const [recording, setRecording] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const activeRef = useRef(active);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingTimer = useRef<number | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { activeRef.current = active; }, [active]);

  const loadConversations = useCallback(async () => {
    try {
      const r = await api.chatConversations();
      setConversations(r.conversations);
      if (r.me?.id) setMeId(r.me.id);
    } catch { /* polling retries */ }
  }, []);

  const loadMessages = useCallback(async (key: string, beforeId?: number) => {
    try {
      const r = await api.chatMessages(key, beforeId);
      setMessages((cur) => {
        if (!beforeId) return r.results;
        const seen = new Set(cur.map((m) => m.id));
        return [...r.results.filter((m) => !seen.has(m.id)), ...cur];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load messages.");
    }
  }, []);

  useEffect(() => { void loadConversations(); }, [loadConversations]);
  useEffect(() => { void loadMessages(active); setMobileOpen(true); }, [active, loadMessages]);

  // WebSocket (single connection; re-subscribe DMs on conversation change)
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/chat/?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;
    ws.onopen = () => {
      if (activeRef.current.startsWith("dm:")) {
        ws.send(JSON.stringify({ type: "subscribe_dm", user_id: Number(activeRef.current.slice(3)) }));
      }
    };
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(String(ev.data)) as { type?: string; message?: Row; id?: number; username?: string };
        if (data.type === "message" && data.message) {
          const m = data.message;
          const isTeam = m.kind === "team";
          const convKey = isTeam ? "team" : `dm:${(m.sender as Row | undefined)?.id ?? m.recipient}`;
          const mine = Number((m.sender as Row | undefined)?.id ?? -1) === meId;
          const peerId = isTeam ? null : Number(m.recipient ?? (m.sender as Row | undefined)?.id);
          const relevant = isTeam ? activeRef.current === "team" : activeRef.current === `dm:${mine ? peerId : (m.sender as Row | undefined)?.id}`;
          void convKey;
          setMessages((cur) => (relevant && !cur.some((x) => x.id === m.id) ? [...cur, m] : cur));
          void loadConversations();
        } else if (data.type === "deleted" && data.id) {
          setMessages((cur) => cur.filter((x) => x.id !== data.id));
        } else if (data.type === "typing" && data.username) {
          setTypingUser(String(data.username));
          window.clearTimeout(typingTimer.current);
          typingTimer.current = window.setTimeout(() => setTypingUser(""), 2500);
        }
      } catch { /* ignore malformed frames */ }
    };
    const poll = window.setInterval(() => { void loadMessages(activeRef.current); void loadConversations(); }, 10000);
    return () => { window.clearInterval(poll); ws.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (active.startsWith("dm:") && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "subscribe_dm", user_id: Number(active.slice(3)) }));
    }
  }, [active]);

  useEffect(() => {
    // Composer state must not leak across conversations.
    setReplyTo(null);
    setAttach(null);
    setShowUploader(false);
    setForwardFor(null);
  }, [active]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, active]);

  async function send(ev: React.FormEvent) {
    ev.preventDefault();
    if (!draft.trim() && !attach) return;
    try {
      const saved = await api.chatSend(active, draft.trim(), attach ?? undefined, replyTo ? Number(replyTo.id) : undefined);
      setMessages((cur) => (cur.some((x) => x.id === saved.id) ? cur : [...cur, saved as unknown as Row]));
      setDraft(""); setAttach(null); setReplyTo(null); setShowUploader(false);
      void loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    }
  }

  async function toggleRecord() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const ext = (recorder.mimeType || "audio/webm").includes("mp4") ? "m4a" : "webm";
        setAttach({ file: new File([blob], `voice-note-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.${ext}`, { type: blob.type }) , name: `Voice note.${ext}` });
        setRecording(false);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access was denied — check browser permissions to record voice notes.");
    }
  }

  async function forwardTo(conversation: string) {
    if (!forwardFor) return;
    try {
      const saved = await api.forwardChatMessage(Number(forwardFor.id), conversation);
      if (conversation === active) {
        setMessages((cur) => [...cur, saved as unknown as Row]);
      }
      setNoticeMsg(`Forwarded to ${conversation === "team" ? "Team channel" : "direct message"}.`);
      setForwardFor(null);
      void loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Forward failed.");
    }
  }

  const [noticeMsg, setNoticeMsg] = useState("");
  const filtered = conversations.filter((c) => String(c.label ?? "").toLowerCase().includes(search.toLowerCase()));
  const activeConv = conversations.find((c) => String(c.key) === active);
  const dayLabel = (iso: unknown) => {
    if (!iso) return "";
    const d = new Date(String(iso));
    const today = new Date();
    const yesterday = new Date(today.getTime() - 86400000);
    const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    if (same(d, today)) return "Today";
    if (same(d, yesterday)) return "Yesterday";
    return d.toLocaleDateString();
  };
  const timeLabel = (iso: unknown) => (iso ? new Date(String(iso)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");

  return (
    <div className={`chat-layout whatsapp${mobileOpen ? " chat-open" : ""}`}>
      <div className="chat-list-panel">
        <input className="chat-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search conversations…" aria-label="Search conversations" />
        <div className="chat-list">
          {filtered.map((c) => {
            const last = (c.last_message ?? null) as Row | null;
            const other = (c.other ?? null) as Row | null;
            const label = String(c.label ?? "Conversation");
            return (
              <button key={String(c.key)} type="button" className={active === c.key ? "chat-conv active" : "chat-conv"}
                onClick={() => { setActive(String(c.key)); setMessages([]); }}>
                <span className="chat-avatar" data-hue={label.length % 5}>
                  {c.kind === "team" ? "AIK" : label.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <span className="chat-conv-main">
                  <span className="chat-conv-top"><strong>{label}</strong><small>{last ? timeLabel(last.created_at) : ""}</small></span>
                  <span className="chat-conv-preview">
                    {last ? (
                      <>{Number((last.sender as Row | undefined)?.id ?? -1) === meId ? "You: " : ""}{last.body || (last.attachment_name ? "📎 Attachment" : "…")}</>
                    ) : other ? "Say hello 👋" : "Team announcements & coordination"}
                  </span>
                </span>
                {Number(c.unread ?? 0) > 0 && <span className="staff-badge">{cell(c.unread)}</span>}
              </button>
            );
          })}
          {filtered.length === 0 && <p className="muted">No conversations match.</p>}
        </div>
      </div>

      <div className="form-card chat-pane whatsapp-pane">
        <div className="chat-pane-head">
          <button type="button" className="btn small chat-back" onClick={() => setMobileOpen(false)}>←</button>
          <span className="chat-avatar" data-hue={String(activeConv?.label ?? "").length % 5}>
            {active === "team" ? "AIK" : String(activeConv?.label ?? "?").split(/\s+/).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}
          </span>
          <div>
            <strong>{String(activeConv?.label ?? (active === "team" ? "Team channel" : "Direct message"))}</strong>
            <small className="chat-status">{typingUser ? `${typingUser} is typing…` : active === "team" ? "All staff" : "Staff direct message"}</small>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        {noticeMsg && <p className="status">{noticeMsg}</p>}

        <div className="chat-messages" ref={scrollRef}>
          {messages.length >= 50 && (
            <button type="button" className="btn small" onClick={() => void loadMessages(active, Number(messages[0].id))}>
              ↑ Load earlier messages
            </button>
          )}
          {messages.map((m, i) => {
            const sender = (m.sender ?? {}) as Row;
            const mine = meId !== null && Number(sender.id ?? -1) === meId;
            const showDay = i === 0 || dayLabel(messages[i - 1]?.created_at) !== dayLabel(m.created_at);
            const replyData = (m.reply_to_data ?? null) as Row | null;
            const readBy = Array.isArray(m.read_by) ? (m.read_by as string[]) : [];
            const prevSender = i > 0 ? Number((((messages[i - 1].sender ?? {}) as Row).id) ?? -1) : -1;
            const sameSender = prevSender === Number(sender.id ?? -1);
            return (
              <Fragment key={String(m.id)}>
                {showDay && <div className="chat-day">{dayLabel(m.created_at)}</div>}
                <div className={mine ? "chat-msg mine" : "chat-msg theirs"}>
                  {!mine && !sameSender && <strong className="chat-sender">{cell(sender.username)}</strong>}
                  {Boolean(m.is_forwarded) && <div className="chat-forwarded">↪ Forwarded</div>}
                  {replyData && (
                    <div className="chat-quote">
                      <strong>{cell(replyData.sender_name)}</strong>
                      <span>{cell(replyData.body || replyData.attachment_name)}</span>
                    </div>
                  )}
                  <p className="chat-body">{cell(m.body)}</p>
                  <ChatAttachment msg={m} />
                  <span className="chat-meta">
                    <small>{timeLabel(m.created_at)}</small>
                    {mine && <span className={readBy.length ? "ticks read" : "ticks"}>{readBy.length ? "✓✓" : "✓"}</span>}
                  </span>
                  <span className="chat-actions">
                    <button type="button" onClick={() => setReplyTo(m)}>Reply</button>
                    <button type="button" onClick={() => setForwardFor(m)}>Forward</button>
                    {mine && <button type="button" onClick={() => void (async () => {
                      try { await api.deleteChatMessage(Number(m.id)); setMessages((cur) => cur.filter((x) => x.id !== m.id)); } catch { /* keep */ }
                    })()}>Delete</button>}
                  </span>
                </div>
              </Fragment>
            );
          })}
          {messages.length === 0 && <p className="muted">No messages yet — start the conversation.</p>}
        </div>

        {forwardFor && (
          <div className="chat-forward-panel">
            <strong>Forward to…</strong>
            {conversations.map((c) => (
              <button key={String(c.key)} type="button" className="btn small" onClick={() => void forwardTo(String(c.key))}>
                {cell(c.label)}
              </button>
            ))}
            <button type="button" className="btn small" onClick={() => setForwardFor(null)}>Cancel</button>
          </div>
        )}

        {replyTo && (
          <div className="chat-reply-bar">
            <span>Replying to <strong>{cell((replyTo.sender as Row | undefined)?.username)}</strong>: {cell((replyTo.body as string) || "attachment")}</span>
            <button type="button" className="linklike" onClick={() => setReplyTo(null)}>×</button>
          </div>
        )}
        {attach && (
          <p className="chat-attach-bar">
            📎 {attach.name}
            <button type="button" className="linklike" onClick={() => setAttach(null)}>remove</button>
          </p>
        )}
        {showUploader && (
          <MediaUploader multiple={false} accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip" onReady={(r) => {
            if (r.file) setAttach({ file: r.file, name: r.file.name });
            else if (r.url) setAttach({ url: r.url, name: r.name ?? "attachment" });
          }} />
        )}

        <form onSubmit={send} className="chat-input-row">
          <button type="button" className="btn small" title="Attach image/video/audio/PDF/Word/PowerPoint"
            onClick={() => setShowUploader(!showUploader)}>📎</button>
          <button type="button" className={recording ? "btn small primary" : "btn small"} title={recording ? "Stop recording" : "Record voice note"}
            onClick={() => void toggleRecord()}>{recording ? "■ Stop" : "🎙"}</button>
          <input value={draft} onChange={(e) => {
            setDraft(e.target.value);
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: "typing", conversation: active }));
            }
          }} placeholder="Type a message…" aria-label="Chat message" />
          <button type="submit" className="btn primary">Send</button>
        </form>
      </div>
    </div>
  );
}

function ChatAttachment({ msg }: { msg: Row }) {
  const resolve = (v: unknown): string => {
    const s = String(v ?? "");
    if (!s) return "";
    if (s.startsWith("http") || s.startsWith("/")) return s;
    return `/media/${s}`;
  };
  const fileUrl = resolve(msg.attachment_file);
  const url = String(msg.attachment_url ?? "");
  let name = String(msg.attachment_name ?? "");
  const src = fileUrl || url;
  if (!name || name === "attachment") {
    name = decodeURIComponent((src.split("/").pop() ?? "").split("?")[0]) || "file";
  }
  if (!src && !name) return null;
  if (!src) return <div className="chat-attach-chip">📎 {name}</div>;
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const size = Number(msg.attachment_size ?? 0);
  const sizeLabel = size > 0 ? ` · ${size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(size / 1024)} KB`}` : "";
  if (["mp4", "webm", "mov", "m4v"].includes(ext)) return <video src={src} controls className="chat-video" />;
  if (["mp3", "ogg", "wav", "m4a", "aac"].includes(ext)) {
    return (
      <div className="chat-attach-audio">
        <span>🎵 {name}{sizeLabel}</span>
        <audio src={src} controls className="chat-audio" />
      </div>
    );
  }
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) {
    return (
      <a href={src} target="_blank" rel="noreferrer" title={name}>
        <img src={src} alt={name} className="chat-image" />
      </a>
    );
  }
  const icon = ext === "pdf" ? "📕" : ["doc", "docx"].includes(ext) ? "📘"
    : ["xls", "xlsx", "csv"].includes(ext) ? "📗"
    : ["ppt", "pptx"].includes(ext) ? "📙"
    : ext === "zip" ? "🗜" : "📄";
  const kind = ext === "pdf" ? "PDF" : ["doc", "docx"].includes(ext) ? "Word document"
    : ["xls", "xlsx", "csv"].includes(ext) ? "Spreadsheet"
    : ["ppt", "pptx"].includes(ext) ? "Presentation"
    : ext === "zip" ? "Archive" : "Document";
  return (
    <a className="chat-attach-chip" href={src} target="_blank" rel="noreferrer" download={name}>
      <span className="attach-icon" aria-hidden="true">{icon}</span>
      <span className="attach-meta">
        <strong>{name}</strong>
        <small>{kind}{sizeLabel} · Download ↓</small>
      </span>
    </a>
  );
}

/** Own-profile editor: identity details, security summary, membership link, token rotation. */
function ProfilePanel({ onSaved }: { onSaved?: () => void }) {
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", bio: "" });
  const [meta, setMeta] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [deactPw, setDeactPw] = useState("");
  const [deactMsg, setDeactMsg] = useState("");

  useEffect(() => {
    api.staffProfile()
      .then((r) => {
        setMeta(r);
        setForm({
          first_name: String(r.first_name ?? ""),
          last_name: String(r.last_name ?? ""),
          email: String(r.email ?? ""),
          phone: String(r.phone ?? ""),
          bio: String(r.bio ?? ""),
        });
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your profile."));
  }, []);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.updateStaffProfile(form);
      setNotice("Profile updated.");
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function rotate() {
    if (!window.confirm("Rotate your sign-in token? Other devices will be signed out; this browser stays signed in with the new token.")) return;
    try {
      const res = await api.rotateToken();
      setToken(res.token);
      setNotice("Token rotated — this device stays signed in; other devices must sign in again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rotation failed.");
    }
  }

  const security = (meta?.security ?? {}) as Row;
  const membership = (meta?.membership ?? null) as Row | null;

  return (
    <>
      <div className="chart-grid">
        <section className="chart-card">
          <h2>Account</h2>
          <p><strong>{String(meta?.username ?? "…")}</strong></p>
          <p className="muted">
            {Array.isArray(meta?.groups) ? (meta.groups as string[]).join(", ") : "Staff"}
            {meta?.is_superuser ? " · Super Admin" : ""}
          </p>
          <p className="muted">Joined {meta?.date_joined ? new Date(String(meta.date_joined)).toLocaleDateString() : "—"}</p>
          {membership && (
            <p className="muted">
              Society membership: {String(membership.member_ref ?? "")} · {String(membership.membership_type ?? "")}
              {membership.role_title ? ` · ${String(membership.role_title)}` : ""} · {String(membership.status ?? "")}
            </p>
          )}
        </section>
        <section className="chart-card">
          <h2>Security</h2>
          <p>Authenticator (TOTP): <strong>{security.totp_enabled ? "Enabled" : "Not enabled"}</strong></p>
          <p>Email OTP verified: <strong>{security.email_verified || security.email_otp_verified ? "Yes" : "Pending first sign-in"}</strong></p>
          <p>Backup codes remaining: <strong>{cell(security.backup_codes_remaining)}</strong></p>
          {Boolean(security.must_setup_2fa) && <p className="error">Complete TOTP setup in Security &amp; sign-in to unlock the portal.</p>}
          <button type="button" className="btn small" onClick={() => void rotate()}>Rotate sign-in token</button>
        </section>
      </div>

      <section className="form-card">
        <h3>Profile picture &amp; account</h3>
        <div className="profile-avatar-row">
          {meta?.avatar_url ? (
            <img src={String(meta.avatar_url)} alt="Your profile picture" className="avatar-img" />
          ) : (
            <span className="avatar-placeholder" aria-hidden="true">{String(meta?.username ?? "?").slice(0, 1).toUpperCase()}</span>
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
                    setMeta((m) => (m ? { ...m, avatar_url: r.avatar_url ?? null } : m));
                    setNotice("Profile picture updated.");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Picture upload failed.");
                  }
                }} />
            </label>
            {Boolean(meta?.avatar_url) && (
              <button type="button" className="btn small" onClick={async () => {
                await api.removeAvatar().catch(() => undefined);
                const r = await api.myProfile().catch(() => null);
                if (r) setMeta((m) => (m ? { ...m, avatar_url: r.avatar_url ?? null } : m));
              }}>Remove</button>
            )}
            <p className="muted">PNG, JPG, GIF or WebP, up to 5 MB.</p>
          </div>
        </div>
        <div className="danger-zone">
          <h3>Deactivate my account</h3>
          <p className="muted">
            Signs you out everywhere immediately. The account is permanently deleted
            after 90 days unless a Super Admin reactivates it sooner.
          </p>
          <label>Password<input type="password" value={deactPw} onChange={(e) => setDeactPw(e.target.value)} autoComplete="current-password" /></label>
          {deactMsg && <p className="error">{deactMsg}</p>}
          <button type="button" className="btn small danger" onClick={async () => {
            if (!deactPw) { setDeactMsg("Enter your password to confirm."); return; }
            if (!window.confirm("Deactivate your account? You will be signed out everywhere.")) return;
            try {
              await api.deactivateAccount(deactPw);
              setToken(null);
              window.location.href = "/staff";
            } catch (err) {
              setDeactMsg(err instanceof Error ? err.message : "Could not deactivate.");
            }
          }}>Deactivate account</button>
        </div>
      </section>

      <form onSubmit={save} className="form-card">
        <h3>Your details</h3>
        <div className="editor-row">
          <label>First name<input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></label>
          <label>Last name<input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></label>
        </div>
        <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Phone<input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+254 7…" /></label>
        <label>Bio<textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="One or two lines colleagues see in the portal…" /></label>
        {error && <p className="error">{error}</p>}
        {notice && <p className="status">{notice}</p>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
      </form>
    </>
  );
}
