export type PaymentStatus = "pending" | "paid" | "failed" | "cancelled" | "timeout";

export interface StkInitiated {
  success: boolean;
  reference: string;
  checkout_id: string;
  payment_id: number;
  amount_ksh: number;
}

export interface MembershipInitiated extends StkInitiated {
  member_ref: string;
}

export interface ApiEvent {
  id: number;
  title: string;
  slug: string;
  starts_at: string;
  format?: "physical" | "online";
  venue: string;
  online_url?: string;
  description: string;
  google_form_url: string;
  price_ksh?: number;
  capacity: number;
  attendees_count: number;
  confirmed_count?: number;
  recurrence?: string;
  is_template?: boolean;
  next_occurrence_at?: string | null;
  current_tracking_id?: string;
  media_items?: { id: number; kind: string; title: string; file_url: string | null; external_url: string }[];
  waitlisted_count?: number;
  spots_left?: number | null;
}

export interface Article {
  id: number;
  title: string;
  slug: string;
  subtitle?: string;
  body: string;
  body_html?: string;
  category: string;
  author: string;
  is_published: boolean;
  published_at: string | null;
  like_count?: number;
  comment_count?: number;
  views_count?: number;
  cover_image?: string | null;
  attachment?: string | null;
  author_bio?: string;
  appendix?: string;
  references?: string;
  footnotes?: string;
  theme_color?: string;
  heading_font?: string;
  body_font?: string;
  font_scale?: string;
  divider_style?: string;
  numbered_sections?: boolean;
  indent_paragraphs?: boolean;
}

export interface AdminPayment {
  id: number;
  reference: string;
  purpose: string;
  amount_ksh: number;
  phone: string;
  email: string;
  name: string;
  status: PaymentStatus;
  mpesa_receipt: string | null;
  created_at: string;
}

export interface AdminMember {
  id: number;
  member_ref: string | null;
  full_name: string;
  email: string;
  phone: string;
  membership_type: string;
  status: string;
  expiry_date: string | null;
}

export interface Paginated<T> {
  count: number;
  results: T[];
}

export interface ShopProduct {
  id: number;
  name: string;
  slug: string;
  description: string;
  price_ksh: number;
  stock: number;
  image_url: string;
  category_name?: string;
  avg_rating?: number | null;
  review_count?: number;
  active_discount_percent?: number | null;
  images?: { id: number; file: string | null; external_url: string }[];
}

export interface ResourceItem {
  id: number;
  title: string;
  slug: string;
  kind: string;
  summary: string;
  external_url: string;
  file_url: string;
  topic: string;
  year: number | null;
}

export interface LegalCase {
  id: number;
  title: string;
  court: string;
  year: number | null;
  summary: string;
  outcome: string;
  document_url: string;
}

export interface MeResponse {
  success: boolean;
  has_profile: boolean;
  member?: Record<string, unknown> & {
    member_ref?: string | null;
    expiry_date?: string | null;
    status?: string;
  };
}

export interface AnalyticsDashboard {
  members: { total: number; active: number; renewals_due_30d: number; by_status: Record<string, number> };
  payments: {
    paid_total_ksh: number;
    paid_last_30d_ksh: number;
    period_days: number;
    pending: number;
    by_purpose_paid_ksh?: Record<string, number>;
    membership_funnel: { initiated: number; paid: number; conversion_pct: number };
    donation_funnel: { initiated: number; paid: number; conversion_pct: number };
  };
  events: {
    upcoming: { title: string; starts_at: string; rsvps: number; waitlisted: number; capacity: number }[];
    total_attendees: number;
    checked_in: number;
  };
  content: { subscribers_confirmed: number; enquiries_new: number; articles_total?: number; articles_drafts?: number; articles_by_category?: Record<string, number> };
  shop: { orders_paid: number };
  finance?: {
    funds: { slug: string; title: string; raised_ksh: number; spent_ksh: number; progress_pct: number | null }[];
    expenses_verified_ksh: number;
    expenses_pending_verification: number;
    pledges_new: number;
    expenses_by_category_ksh?: Record<string, number>;
    pledges_by_kind?: Record<string, number>;
  };
  visitors?: VisitorStats;
  petitions?: { live: number; total_signatures: number; active: unknown[] };
  media?: { published_items: number; total_plays: number };
}

export interface Fund {
  id: number;
  slug: string;
  title: string;
  description: string;
  goal_ksh: number | null;
  image_url: string;
  allows_in_kind: boolean;
  is_active: boolean;
  raised_ksh: number;
  spent_ksh: number;
  remaining_ksh: number;
  progress_pct: number | null;
}

export interface SponsorshipCase {
  id: number;
  fund: number;
  title: string;
  need_summary: string;
  target_ksh: number | null;
  status: string;
  raised_ksh: number;
  progress_pct: number | null;
}

export interface PetitionAttachment {
  id: number;
  title: string;
  kind: string;
  description: string;
  file: string | null;
  external_url: string;
}

export interface Petition {
  id: number;
  title: string;
  slug: string;
  summary: string;
  the_ask: string;
  target_authority: string;
  body: string;
  goal_count: number;
  status: string;
  endorsed_by_aik: boolean;
  image_url: string;
  signature_count: number;
  progress_pct: number | null;
  attachments?: PetitionAttachment[];
  updates?: { id: number; title: string; body: string; created_at: string }[];
}

export interface MediaItem {
  id: number;
  title: string;
  slug: string;
  kind: string;
  origin: string;
  creator: string;
  description: string;
  external_url: string;
  embed_url: string;
  topics?: string;
  series?: string;
  file_url: string | null;
  image_url: string;
  duration_minutes: number | null;
  featured: boolean;
  access: string;
  plays_count: number;
  transcript?: string;
}

export interface VisitorStats {
  period_days: number;
  unique_visitors: number;
  sessions: number;
  events: number;
  funnel: Record<string, number>;
  top_pages: { path: string; n: number }[];
  devices: Record<string, number>;
}
