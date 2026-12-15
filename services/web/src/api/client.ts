import type {
  AdminMember,
  AdminPayment,
  AnalyticsDashboard,
  ApiEvent,
  Article,
  Fund,
  LegalCase,
  MediaItem,
  MeResponse,
  MembershipInitiated,
  Paginated,
  PaymentStatus,
  Petition,
  SponsorshipCase,
  VisitorStats,
  ResourceItem,
  ShopProduct,
  StkInitiated,
} from "./types";

const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? "";
const TOKEN_KEY = "aik_admin_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Token ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const message =
      (typeof body["message"] === "string" && (body["message"] as string)) ||
      Object.values(body).flat().join(" ") ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return body as T;
}

export const api = {
  // Memberships service
  saveMembershipDraft: (data: Record<string, unknown>) =>
    request<{ success: boolean; draft_id: number }>("/api/memberships/draft/", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  applyMembership: (data: Record<string, unknown>) =>
    request<MembershipInitiated>("/api/memberships/apply/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Payments service
  donate: (data: Record<string, unknown>) =>
    request<StkInitiated>("/api/payments/donations/", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  paymentStatus: (checkoutId: string) =>
    request<{ success: boolean; status: PaymentStatus; mpesa_receipt: string | null }>(
      `/api/payments/status/${encodeURIComponent(checkoutId)}/`,
    ),

  // Events service
  listEvents: () => request<Paginated<ApiEvent>>("/api/events/events/"),

  // Content service
  listArticles: () => request<Paginated<Article>>("/api/content/articles/?is_published=true"),
  subscribe: (data: Record<string, unknown>) =>
    request<{ success: boolean; message: string }>("/api/content/newsletter/subscribe/", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  enquiry: (data: Record<string, unknown>) =>
    request<{ success: boolean; message: string }>("/api/content/contact/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Auth + staff (payments/memberships/events/content admin lists)
  login: async (username: string, password: string): Promise<string> => {
    const body = await request<{ token: string }>("/api/auth/token/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setToken(body.token);
    return body.token;
  },
  staffLogin: (data: Record<string, string>) => request<{ challenge: string; method: "email" | "totp"; email_hint: string; expires_in: number }>("/api/auth/staff/", { method: "POST", body: JSON.stringify(data) }),
  staffVerify: (challenge: string, code: string) => request<{ token: string; username: string }>("/api/auth/staff/verify/", { method: "POST", body: JSON.stringify({ challenge, code }) }),
  staffDirectory: () => request<{ results: Record<string, unknown>[] }>("/api/auth/staff/directory/"),
  updateStaff: (data: Record<string, unknown>) => request<{ success: boolean }>("/api/auth/staff/directory/", { method: "PATCH", body: JSON.stringify(data) }),
  staffInvites: () => request<{ roles: string[]; results: Record<string, unknown>[] }>("/api/auth/staff/invites/"),
  inviteStaff: (email: string, role: string) => request<{ success: boolean }>("/api/auth/staff/invites/", { method: "POST", body: JSON.stringify({ email, role }) }),
  acceptStaffInvite: (token: string, password: string) => request<{ success: boolean }>("/api/auth/staff/invites/accept/", { method: "POST", body: JSON.stringify({ token, password }) }),
  staffSecurity: (data?: Record<string, string>) => request<Record<string, unknown>>("/api/auth/staff/security/", { method: data ? "POST" : "GET", ...(data ? { body: JSON.stringify(data) } : {}) }),
  adminPayments: () => request<Paginated<AdminPayment>>("/api/payments/"),
  adminMembers: () => request<Paginated<AdminMember>>("/api/memberships/"),

  // Member portal (memberships service, authenticated user)
  registerAccount: (data: Record<string, unknown>) =>
    request<{ success: boolean; token: string }>("/api/memberships/register-account/", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  me: () => request<MeResponse>("/api/memberships/me/"),
  updateMe: (data: Record<string, unknown>) =>
    request<{ success: boolean; member: Record<string, unknown> }>("/api/memberships/me/", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  myReceipts: () =>
    request<{ success: boolean; results: AdminPayment[] }>("/api/memberships/me/receipts/"),
  myTickets: () =>
    request<{ success: boolean; results: Record<string, unknown>[] }>("/api/memberships/me/tickets/"),
  renewMembership: () =>
    request<StkInitiated>("/api/memberships/me/renew/", { method: "POST", body: "{}" }),
  cancelAttendees: (data: Record<string, unknown>) =>
    request<{ success: boolean; status: string }>("/api/events/attendees/cancel/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Shop service
  listProducts: () => request<Paginated<ShopProduct>>("/api/shop/products/"),
  shopOrderLookup: (reference: string, phone: string) =>
    request<{ success: boolean; status: string; payment_status: string | null; mpesa_receipt: string | null }>(
      `/api/shop/orders/${encodeURIComponent(reference)}/?phone=${encodeURIComponent(phone)}`,
    ),
  shopCheckout: (data: Record<string, unknown>) =>
    request<StkInitiated & { reference: string }>("/api/shop/checkout/", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Content hub
  listResources: (kind?: string) =>
    request<Paginated<ResourceItem>>(`/api/content/resources/${kind ? `?kind=${kind}` : ""}`),
  listLegalCases: () => request<Paginated<LegalCase>>("/api/content/legal-cases/"),
  mediaKit: () =>
    request<{ boilerplate: string; contact_email: string; phone_whatsapp: string; address: string;
              assets: ResourceItem[] }>("/api/content/media-kit/"),

  // Staff / analytics
  analytics: () => request<AnalyticsDashboard>("/api/analytics/dashboard/"),
  adminAttendees: () => request<Paginated<Record<string, unknown>>>("/api/events/attendees/"),
  adminSubscribers: () => request<Paginated<Record<string, unknown>>>("/api/content/subscribers/"),
  adminEnquiries: () => request<Paginated<Record<string, unknown>>>("/api/content/enquiries/"),
  adminInboundEmails: () => request<Paginated<Record<string, unknown>>>("/api/content/inbound-email/"),
  updateInboundEmail: (id: number, status: string) => request<Record<string, unknown>>(`/api/content/inbound-email/${id}/`, { method: "PATCH", body: JSON.stringify({ status }) }),
  adminNotifications: () => request<Paginated<Record<string, unknown>>>("/api/notifications/"),
  updateMemberStatus: (id: number, statusValue: string) =>
    request<{ success: boolean }>(`/api/memberships/${id}/status/`, {
      method: "PATCH",
      body: JSON.stringify({ status: statusValue }),
    }),
  exportCsv: async (path: string, filename: string): Promise<void> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      headers: token ? { Authorization: `Token ${token}` } : {},
    });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
  // Finance: funds, cases, pledges, expenses
  listFunds: () => request<Paginated<Fund>>("/api/payments/funds/"),
  listCases: (fundId?: number) =>
    request<Paginated<SponsorshipCase>>(`/api/payments/cases/${fundId ? `?fund=${fundId}` : ""}`),
  fundSummary: (id: number) => request<Record<string, unknown>>(`/api/payments/funds/${id}/public-summary/`),
  createPledge: (data: Record<string, unknown>) =>
    request<{ id: number }>("/api/payments/pledges/", { method: "POST", body: JSON.stringify(data) }),
  adminExpenses: () => request<Paginated<Record<string, unknown>>>("/api/payments/expenses/"),
  createExpense: (data: Record<string, unknown>) =>
    request<{ id: number }>("/api/payments/expenses/", { method: "POST", body: JSON.stringify(data) }),
  verifyExpense: (id: number) =>
    request<{ success: boolean }>(`/api/payments/expenses/${id}/verify/`, { method: "POST", body: "{}" }),
  rejectExpense: (id: number) =>
    request<{ success: boolean }>(`/api/payments/expenses/${id}/reject/`, { method: "POST", body: "{}" }),
  adminPledges: () => request<Paginated<Record<string, unknown>>>("/api/payments/pledges/"),
  updatePledgeStatus: (id: number, statusValue: string) =>
    request<{ success: boolean }>(`/api/payments/pledges/${id}/`, {
      method: "PATCH", body: JSON.stringify({ status: statusValue }),
    }),
  createFund: (data: Record<string, unknown>) =>
    request<Fund>("/api/payments/funds/", { method: "POST", body: JSON.stringify(data) }),

  // Petitions
  listPetitions: () => request<Paginated<Petition>>("/api/petitions/petitions/"),
  requestPetitionOtp: (contactType: string, contactValue: string) =>
    request<{ success: boolean }>("/api/petitions/request-otp/", {
      method: "POST", body: JSON.stringify({ contact_type: contactType, contact_value: contactValue }),
    }),
  signPetition: (slug: string, data: Record<string, unknown>) =>
    request<{ success: boolean; signature_count: number; withdraw_token: string }>(
      `/api/petitions/petitions/${encodeURIComponent(slug)}/sign/`,
      { method: "POST", body: JSON.stringify(data) },
    ),
  withdrawPetition: (slug: string, withdrawToken: string) =>
    request<{ success: boolean }>(`/api/petitions/petitions/${encodeURIComponent(slug)}/withdraw/`, {
      method: "POST", body: JSON.stringify({ withdraw_token: withdrawToken }),
    }),
  adminPetitions: () => request<Paginated<Petition>>("/api/petitions/petitions/"),
  createPetition: (data: Record<string, unknown>) =>
    request<Petition>("/api/petitions/petitions/", { method: "POST", body: JSON.stringify(data) }),
  adminSignatures: () => request<Paginated<Record<string, unknown>>>("/api/petitions/signatures/"),
  updatePetition: (slug: string, data: Record<string, unknown>) =>
    request<Petition>(`/api/petitions/petitions/${encodeURIComponent(slug)}/`, {
      method: "PATCH", body: JSON.stringify(data),
    }),
  createArticle: (data: Record<string, unknown>) =>
    request<Article>("/api/content/articles/", { method: "POST", body: JSON.stringify(data) }),

  // Media library
  listMedia: () => request<Paginated<MediaItem>>("/api/media/items/"),
  mediaPlay: (slug: string) =>
    request<{ success: boolean; embed_url: string | null; external_url: string | null; file_url: string | null }>(
      `/api/media/items/${encodeURIComponent(slug)}/play/`, { method: "POST", body: "{}" },
    ),
  createMedia: async (form: FormData): Promise<MediaItem> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/media/items/`, {
      method: "POST",
      headers: token ? { Authorization: `Token ${token}` } : {},
      body: form,
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(String(body["detail"] ?? `Create failed (${res.status})`));
    return body as unknown as MediaItem;
  },
  visitorStats: () => request<VisitorStats>("/api/tracking/stats/"),
adminArticles: () => request<Paginated<Article>>("/api/content/articles/"),
  articleSave: async (form: FormData, id?: number): Promise<Article> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/content/articles/${id ? `${id}/` : ""}`, {
      method: id ? "PATCH" : "POST",
      headers: token ? { Authorization: `Token ${token}` } : {},
      body: form,
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(String(body["detail"] ?? `Save failed (${res.status})`));
    return body as unknown as Article;
  },
  uploadPetitionAttachment: async (slug: string, form: FormData): Promise<unknown> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/petitions/petitions/${encodeURIComponent(slug)}/attachments/`, {
      method: "POST",
      headers: token ? { Authorization: `Token ${token}` } : {},
      body: form,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String((body as Record<string, unknown>)["detail"] ?? `Upload failed (${res.status})`));
    return body;
  },
  adminOrders: () => request<Paginated<Record<string, unknown>>>("/api/shop/orders/"),
  providerStatus: () =>
    request<Record<string, unknown>>("/api/notifications/providers/"),
  // Analytics charts + recurring events + member detail updates
  timeseries: (days = 30) =>
    request<{ labels: string[]; series: Record<string, number[]> }>(`/api/analytics/timeseries/?days=${days}`),
  refreshRecurring: () =>
    request<{ success: boolean }>("/api/events/refresh-recurring/", { method: "POST", body: "{}" }),
  updateMember: (id: number, data: Record<string, unknown>) =>
    request<{ success: boolean }>(`/api/memberships/${id}/status/`, {
      method: "PATCH", body: JSON.stringify(data),
    })
};
