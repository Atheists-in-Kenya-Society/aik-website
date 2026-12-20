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
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    // A non-JSON 200 means a hosting rewrite served the HTML app shell
    // instead of the API (backend not reachable) — never treat that as data.
    throw new Error("The AIK service is unreachable right now. Please try again shortly.");
  }
  if (res.status === 401 && token) setToken(null);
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
  googleSignIn: (credential: string) =>
    request<{ success: boolean; token: string; username: string; is_new_user: boolean }>("/api/auth/google/", {
      method: "POST", body: JSON.stringify({ credential }),
    }),
  logout: () =>
    request<{ success: boolean }>("/api/auth/logout/", { method: "POST" }),
  requestPasswordReset: (email: string) =>
    request<{ success: boolean; message: string }>("/api/auth/password-reset/request/", {
      method: "POST", body: JSON.stringify({ email }),
    }),
  confirmPasswordReset: (email: string, code: string, newPassword: string) =>
    request<{ success: boolean; message: string }>("/api/auth/password-reset/confirm/", {
      method: "POST", body: JSON.stringify({ email, code, new_password: newPassword }),
    }),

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
  rsvpEvent: (id: number, data: Record<string, unknown>) =>
    request<{ success: boolean; status: string; ticket_code: string; google_calendar_url: string;
              amount_ksh: number; checkout_id: string | null; reference: string | null }>(
      `/api/events/events/${id}/rsvp/`, { method: "POST", body: JSON.stringify(data) },
    ),

  // Content service
  listArticles: () => request<Paginated<Article>>("/api/content/articles/?is_published=true"),
  getArticle: (slug: string) => request<Article>(`/api/content/articles/${encodeURIComponent(slug)}/`),
  getEvent: (slug: string) => request<ApiEvent>(`/api/events/events/${encodeURIComponent(slug)}/`),
  getProduct: (slug: string) => request<ShopProduct>(`/api/shop/products/${encodeURIComponent(slug)}/`),
  getMediaItem: (slug: string) => request<MediaItem>(`/api/media/items/${encodeURIComponent(slug)}/`),
  securityAudit: () => request<{ results: Record<string, unknown>[] }>("/api/auth/staff/security-audit/"),
  retryNotification: (id: number) =>
    request<{ success: boolean; status: string }>(`/api/notifications/${id}/retry/`, { method: "POST", body: "{}" }),
  likeArticle: (slug: string, visitorId: string) =>
    request<{ liked: boolean; count: number }>(`/api/content/articles/${encodeURIComponent(slug)}/like/`, {
      method: "POST", body: JSON.stringify({ visitor_id: visitorId }),
    }),
  listComments: (slug: string) =>
    request<Record<string, unknown>[]>(`/api/content/articles/${encodeURIComponent(slug)}/comments/`),
  createComment: (slug: string, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/articles/${encodeURIComponent(slug)}/comments/`, {
      method: "POST", body: JSON.stringify(data),
    }),
  updateComment: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/article-comments/${id}/`, {
      method: "PATCH", body: JSON.stringify(data),
    }),
  deleteComment: (id: number) =>
    request<Record<string, unknown>>(`/api/content/article-comments/${id}/`, { method: "DELETE" }),
  listHeroSlides: () => request<Paginated<Record<string, unknown>>>("/api/content/hero-slides/"),
  listPageSections: () => request<Paginated<Record<string, unknown>>>("/api/content/page-sections/"),
  updateHeroSlide: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/hero-slides/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
  updatePageSection: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/page-sections/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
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
  meOrders: () => request<{ success: boolean; results: Record<string, unknown>[] }>("/api/memberships/me/orders/"),
  meNotifications: () => request<{ success: boolean; results: Record<string, unknown>[] }>("/api/memberships/me/notifications/"),
  meActivity: () => request<Record<string, unknown>>("/api/memberships/me/activity/"),
  meEnquiries: () => request<{ success: boolean; results: Record<string, unknown>[] }>("/api/memberships/me/enquiries/"),
  replyMeEnquiry: (id: number, body: string, file?: File | null) => {
    if (file) {
      const form = new FormData();
      form.append("body", body);
      form.append("attachment", file);
      const token = getToken();
      return fetch(`${API_BASE}/api/memberships/me/enquiries/${id}/reply/`, {
        method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
      }).then(async (res) => {
        if (res.status === 401 && token) setToken(null);
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok) throw new Error(String(data["message"] ?? `Send failed (${res.status})`));
        return data as { success: boolean };
      });
    }
    return request<{ success: boolean }>(`/api/memberships/me/enquiries/${id}/reply/`, {
      method: "POST", body: JSON.stringify({ body }),
    });
  },
  myProfile: () => request<Record<string, unknown>>("/api/auth/profile/"),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const token = getToken();
    return fetch(`${API_BASE}/api/auth/profile/avatar/`, {
      method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    }).then(async (res) => {
      if (res.status === 401 && token) setToken(null);
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) throw new Error(String(data["message"] ?? data["detail"] ?? `Upload failed (${res.status})`));
      return data as Record<string, unknown>;
    });
  },
  removeAvatar: () =>
    fetch(`${API_BASE}/api/auth/profile/avatar/`, {
      method: "DELETE", headers: getToken() ? { Authorization: `Token ${getToken()}` } : {},
    }).then((res) => res.json().catch(() => ({}))),
  deactivateAccount: (password: string) =>
    request<{ success: boolean; message: string }>("/api/auth/profile/deactivate/", {
      method: "POST", body: JSON.stringify({ password }),
    }),
  trackOrder: (reference: string) =>
    request<Record<string, unknown>>(`/api/shop/orders/${encodeURIComponent(reference)}/track/`),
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
  checkoutCart: (data: Record<string, unknown>) =>
    request<{ success: boolean; references: string[]; checkout_id: string; amount_ksh: number; discount_amount_ksh: number }>(
      "/api/shop/checkout-cart/", { method: "POST", body: JSON.stringify(data) },
    ),
  orderHistory: (email: string, phone: string) =>
    request<{ success: boolean; results: Record<string, unknown>[] }>(
      `/api/shop/history/?email=${encodeURIComponent(email)}&phone=${encodeURIComponent(phone)}`,
    ),
  shopCheckout: (data: Record<string, unknown>) =>
    request<StkInitiated & { reference: string; discount_amount_ksh?: number }>("/api/shop/checkout/", {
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
  updateProduct: async (id: number, form: FormData): Promise<Record<string, unknown>> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/shop/products/${id}/`, {
      method: "PATCH", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(String(body["detail"] ?? `Update failed (${res.status})`));
    return body;
  },
  uploadProductImage: async (productId: number, form: FormData): Promise<void> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/shop/products/${productId}/images/`, {
      method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    });
    if (!res.ok) throw new Error(`Image upload failed (${res.status})`);
  },
  updateInbound: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/inbound-email/${id}/`, {
      method: "PATCH", body: JSON.stringify(data),
    }),
  updateMember: (id: number, data: Record<string, unknown>) =>
    request<{ success: boolean }>(`/api/memberships/${id}/status/`, {
      method: "PATCH", body: JSON.stringify(data),
    }),
// Generic server-paginated fetch (15 rows/page default, modern DataTable)
  fetchPage: <T>(path: string, page: number, pageSize = 15, search = "") =>
    request<Paginated<T>>(`${path}${path.includes("?") ? "&" : "?"}page=${page}&page_size=${pageSize}${search ? `&search=${encodeURIComponent(search)}` : ""}`),

  // Shop advanced
  listCategories: () => request<Paginated<Record<string, unknown>>>("/api/shop/categories/"),
  createCategory: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/shop/categories/", { method: "POST", body: JSON.stringify(data) }),
  listReviews: (productId?: number) =>
    request<Paginated<Record<string, unknown>>>(`/api/shop/reviews/${productId ? `?product=${productId}` : ""}`),
  createReview: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/shop/reviews/", { method: "POST", body: JSON.stringify(data) }),
  updateReview: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/shop/reviews/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
  listDiscounts: () => request<Paginated<Record<string, unknown>>>("/api/shop/discounts/"),
  createDiscount: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/shop/discounts/", { method: "POST", body: JSON.stringify(data) }),
  listBundles: () => request<Paginated<Record<string, unknown>>>("/api/shop/bundles/"),
  createBundle: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/shop/bundles/", { method: "POST", body: JSON.stringify(data) }),
  createProduct: async (form: FormData): Promise<Record<string, unknown>> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/shop/products/`, {
      method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(String(body["detail"] ?? `Create failed (${res.status})`));
    return body;
  },
  updateOrder: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/shop/orders/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),
  notifyOrder: (id: number, message: string) =>
    request<{ success: boolean }>(`/api/shop/orders/${id}/notify/`, { method: "POST", body: JSON.stringify({ message }) }),
  shopStats: () => request<Record<string, unknown>>("/api/shop/stats/"),

  // Inbox replies & canned responses
  replyEnquiry: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/enquiries/${id}/reply/`, { method: "POST", body: JSON.stringify(data) }),
  replyInbound: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/inbound-email/${id}/reply/`, { method: "POST", body: JSON.stringify(data) }),
  listCanned: () => request<Paginated<Record<string, unknown>>>("/api/content/canned-responses/"),
  createCanned: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/content/canned-responses/", { method: "POST", body: JSON.stringify(data) }),
  updateEnquiry: (id: number, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/content/enquiries/${id}/`, { method: "PATCH", body: JSON.stringify(data) }),

  // Notifications templates & stats
  listTemplates: () => request<Paginated<Record<string, unknown>>>("/api/notifications/templates/"),
  createTemplate: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/notifications/templates/", { method: "POST", body: JSON.stringify(data) }),
  testTemplate: (id: number, recipient: string) =>
    request<{ success: boolean }>(`/api/notifications/templates/${id}/test_send/`, {
      method: "POST", body: JSON.stringify({ recipient, context: { name: "Tester" } }),
    }),
  notificationStats: () => request<Record<string, unknown>>("/api/notifications/stats/"),
  providerTest: (kind: string, phone = "") =>
    request<Record<string, unknown>>(`/api/notifications/providers/test/${kind}/`, {
      method: "POST", body: JSON.stringify({ phone }),
    }),

  // Roles matrix, settings toggles, CMS pages, petition import/analytics, events media, chat
  staffRolePolicies: () =>
    request<{ catalog: Record<string, string[]>; roles: Record<string, unknown>[] }>("/api/auth/staff/roles/"),
  saveRolePolicy: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/auth/staff/roles/", { method: "POST", body: JSON.stringify(data) }),
  myPermissions: () => request<{ matrix: Record<string, Record<string, boolean>> }>("/api/auth/staff/my-permissions/"),
  siteToggles: () => request<Record<string, unknown>>("/api/auth/staff/site-settings/"),
  saveSiteToggles: (toggles: Record<string, boolean>) =>
    request<Record<string, unknown>>("/api/auth/staff/site-settings/", { method: "PUT", body: JSON.stringify({ toggles }) }),
  publicSettings: () => request<Record<string, boolean>>("/api/auth/site-settings/public/"),
  publicPage: (key: string) => request<{ hero_slides: Record<string, unknown>[]; sections: Record<string, unknown>[] }>(`/api/content/pages/${key}/`),
  createHeroSlide: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/content/hero-slides/", { method: "POST", body: JSON.stringify(data) }),
  createPageSection: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>("/api/content/page-sections/", { method: "POST", body: JSON.stringify(data) }),
  importPetitions: async (form: FormData, preview: boolean) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/petitions/import/${preview ? "?preview=1" : ""}`, {
      method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(String((body as Record<string, unknown>)["message"] ?? `Import failed (${res.status})`));
    return body as Record<string, unknown>;
  },
  petitionAnalytics: (slug: string) =>
    request<Record<string, unknown>>(`/api/petitions/petitions/${encodeURIComponent(slug)}/analytics/`),
  createEvent: async (form: FormData) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/events/events/`, {
      method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(String(body["detail"] ?? `Create failed (${res.status})`));
    return body as Record<string, unknown>;
  },
  updateEvent: async (id: number, form: FormData) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/events/events/${id}/`, {
      method: "PATCH", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const detail = Object.values(body).flat().join(" ") || `Update failed (${res.status})`;
      throw new Error(String(body["detail"] ?? detail));
    }
    return body as Record<string, unknown>;
  },
  archiveEvent: (id: number) =>
    request<Record<string, unknown>>(`/api/events/events/${id}/`, {
      method: "PATCH", body: JSON.stringify({ is_archived: true }),
    }),
  uploadEventMedia: async (eventId: number, form: FormData) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/events/events/${eventId}/media/`, {
      method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
    });
    if (!res.ok) throw new Error(`Media upload failed (${res.status})`);
  },
  cloudinarySignature: () =>
    request<{ configured: boolean; cloud_name?: string; api_key?: string; timestamp?: number; signature?: string; folder?: string; upload_url?: string }>(
      "/api/media/cloudinary-signature/", { method: "POST", body: "{}" },
    ),
  chatConversations: () =>
    request<{ me: { id: number; username: string }; conversations: Record<string, unknown>[] }>("/api/chat/conversations/"),
  deleteChatMessage: (id: number) =>
    request<{ success: boolean }>(`/api/chat/messages/${id}/`, { method: "DELETE" }),
  getFees: () => request<{ fees_ksh: Record<string, number> }>("/api/memberships/fees/"),
  createPetitionUpdate: (slug: string, data: Record<string, unknown>) =>
    request<Record<string, unknown>>(`/api/petitions/petitions/${encodeURIComponent(slug)}/updates/`, {
      method: "POST", body: JSON.stringify(data),
    }),
  chatMessages: (conversation: string, beforeId?: number) =>
    request<{ results: Record<string, unknown>[] }>(
      `/api/chat/messages/?conversation=${encodeURIComponent(conversation)}${beforeId ? `&before_id=${beforeId}` : ""}`),
  staffProfile: () => request<Record<string, unknown>>("/api/auth/staff/profile/"),
  updateStaffProfile: (data: Record<string, unknown>) =>
    request<{ success: boolean }>("/api/auth/staff/profile/", { method: "PATCH", body: JSON.stringify(data) }),
  rotateToken: () =>
    request<{ success: boolean; token: string }>("/api/auth/staff/rotate-token/", { method: "POST", body: "{}" }),
  forwardChatMessage: (id: number, conversation: string) =>
    request<Record<string, unknown>>(`/api/chat/messages/${id}/forward/`, {
      method: "POST", body: JSON.stringify({ conversation }),
    }),
  chatSend: async (conversation: string, body: string, attachment?: { url?: string; name?: string; file?: File }, replyToId?: number | null) => {
    const token = getToken();
    if (attachment?.file) {
      const form = new FormData();
      form.append("conversation", conversation);
      form.append("body", body);
      form.append("file", attachment.file);
      form.append("attachment_name", attachment.file.name);
      if (replyToId) form.append("reply_to", String(replyToId));
      const res = await fetch(`${API_BASE}/api/chat/messages/`, {
        method: "POST", headers: token ? { Authorization: `Token ${token}` } : {}, body: form,
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) throw new Error(String(data["message"] ?? `Send failed (${res.status})`));
      return data;
    }
    return request<Record<string, unknown>>("/api/chat/messages/", {
      method: "POST",
      body: JSON.stringify({ conversation, body, attachment_url: attachment?.url ?? "", attachment_name: attachment?.name ?? "", reply_to: replyToId ?? undefined }),
    });
  },
  deleteProductImage: (productId: number, imageId: number) =>
    request<Record<string, unknown>>(`/api/shop/products/${productId}/images/${imageId}/`, { method: "DELETE" }),
  systemInfo: () => request<Record<string, unknown>>("/api/auth/staff/system-info/"),
  chatUnread: () => request<{ unread: number }>("/api/chat/unread/")
};
