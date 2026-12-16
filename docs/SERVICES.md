# AIK services reference

Every capability of atheistsinkenya.org is owned by exactly one service.
Services live as Django apps under `services/api/apps/`; inter-service
effects go through service-layer functions and the `payment_paid` signal
(defined in `apps/payments/signals.py`). The React frontend
(`services/web/`) is a pure consumer of these REST APIs. Staff manage
everything from the unified React Staff portal (role groups seeded by
`seed_roles`: Super Admin, Treasurer, Content Editor, Media Manager,
Membership/Events/Petitions Officers, Auditor); Django Admin mirrors the
same permissions.

Interactive API documentation: **`/api/docs/`** (Swagger UI) and
`/api/schema/` (OpenAPI 3), served by drf-spectacular.

Brand: the UI palette and header/footer/favicon use the society logo's
colours — orange `#F7941E` + deep navy `#1A114B`
(`services/web/public/aik-logo.png`, CSS variables in `styles.css`).
The staff portal (`/staff`) is a standalone shell: public site navigation
is hidden there and the sidebar's **Preview website** switcher returns to
the public site. Public team introductions live at `/team`.

---

## payments — Daraja perfected ledger

**Owns:** all money movement. **Models:** `Payment` (reference, checkout_id,
purpose membership/donation/shop, amount, phone, status, result_code,
M-Pesa receipt, `member_ref`/`external_ref` loose links to owners).

| Endpoint | Who | Description |
|---|---|---|
| `POST /api/payments/donations/` | public (throttled) | Validate donor + amount, create ledger row, fire STK Push |
| `POST /api/payments/daraja/callback/` | Safaricom | Idempotent callback; amount mismatches are audited; sends `payment_paid` once |
| `GET /api/payments/status/<checkout_id>/` | public | Frontend polling. `?refresh=1` asks Daraja for the final result (missed-callback reconciliation) |
| `GET /api/payments/` · `GET /api/payments/export/` | staff | Ledger list + reconciliation CSV (audited) |
| `GET/POST /api/payments/funds/` | public read / Treasurer write | Donation funds (staff-managed appeals: coffee, media team, sponsorship, mission, legal…) with **ledger-computed** raised/spent/progress |
| `GET /api/payments/funds/<id>/public-summary/` | public | Transparency: raised/spent/remaining + verified expense titles (never payees) |
| `GET/POST /api/payments/cases/` | public read / Treasurer write | Privacy-safe sponsorship cases (e.g. sponsor a needy atheist) |
| `POST /api/payments/pledges/` · staff list/PATCH | public / staff | Pledges of money, **books**, items, time and skills with fulfilment tracking |
| `GET/POST /api/payments/expenses/` + `verify`/`reject`/`export` | staff / Treasurer | Expense ledger; only verified rows count against fund balances |

**Integration:** `apps/payments/daraja.py` (OAuth token cache, STK push,
status query, password generation; sandbox 174379 ↔ production Paybill
522533 via env). **Failure modes:** Daraja rejection marks the row `failed`
and returns 422; cancelled/timeout surface in the UI with retry guidance;
duplicate callbacks never double-fire effects.

## memberships — who belongs

**Owns:** people and their membership lifecycle. **Models:** `Member`
(draft → pending_payment → active/expired/suspended, member_ref, expiry,
consents, optional login `user`).

| Endpoint | Who | Description |
|---|---|---|
| `POST /api/memberships/draft/` | public | Save one multi-step form stage; returns `draft_id` |
| `POST /api/memberships/apply/` | public | Eligibility + Terms enforced; fee selected by tier; STK Push via payments |
| `POST /api/memberships/register-account/` | public | Create portal login + draft profile; returns token |
| `GET/PATCH /api/memberships/me/` | member | Profile (auto-links an application made with the same email) + communication preferences |
| `GET /api/memberships/me/receipts/` · `me/tickets/` | member | Own payment receipts / event tickets |
| `POST /api/memberships/me/renew/` | member | Renewal STK; on paid callback the expiry **extends** from the current date |
| `GET /api/memberships/<ref>/status/?phone=` | public | Minimal status lookup (phone must match) |
| `GET /api/memberships/` · `PATCH /<id>/status/` · `GET /export/` | staff | Directory, suspend/activate/expire (audited), CSV |

**Effects:** `payment_paid` receiver activates membership and sends
welcome SMS/email. **Jobs:** `send_renewal_reminders` (daily; 30d/7d
deduped reminders + expiry).

## events — gatherings

**Owns:** events, RSVPs, tickets, attendance. **Assistant relationship:**
Google Forms/Sheets remains the data-entry front-end; this service owns
identity (dedupe), ticketing and communications.

| Endpoint | Who | Description |
|---|---|---|
| `GET/POST /api/events/events/` | public read / staff write | Catalogue with `confirmed_count`, `waitlisted_count`, `spots_left` |
| `GET /api/events/events/<id>/calendar/` | public | `.ics` download |
| `POST /api/events/google-sync/` | Apps Script (secret header) | Sheet rows → normalised, deduped attendees; waitlist when full |
| `POST /api/events/attendees/cancel/` | attendee | Cancel by ticket+phone/email; promotes waitlist head with ticket |
| `GET /api/events/attendees/` · `POST …/check_in/` · `GET …/export/` | staff | Lists, door check-in by ticket code, CSV |

**Jobs:** `send_event_reminders` (hourly, T-24h/T-2h, flag-deduped);
`generate_recurring_events` (monthly: Godless Corner 2nd Sunday 16:00,
Atheist Wednesday weekly 22:00 EAT).

## notifications — every message accounted for

**Owns:** the outbox. **Models:** `Notification` (channel, recipient,
status queued/sent/failed/logged, provider ref, related ref).

Other services only call `queue_sms` / `queue_email`. Email goes through
Django mail (configure SMTP); SMS through the configured provider
(Africa’s Talking) — with none configured, messages are recorded as
`logged` rather than dropped, so dev/staging never silently lose comms.

| Endpoint | Who | Description |
|---|---|---|
| `GET /api/notifications/` | staff | Outbox list (filter channel/status) |
| `POST /api/notifications/dispatch_pending/` | staff | Retry queued rows |
| `GET /api/notifications/providers/` | staff | Which providers are actually configured |

**Job:** `dispatch_notifications` (cron retry).

## content — voice of the society

**Owns:** articles/blog & press statements, newsletter subscribers,
contact/volunteer/media enquiries, and the FoRB/legal resource hub.

| Endpoint | Who | Description |
|---|---|---|
| `GET/POST/PATCH /api/content/articles/` | public read (published) / staff write | Staff editor (toolbar + live preview in `/staff` → Articles & Blog) with cover-image and attachment uploads; save-draft vs publish; publishing (incl. edit→publish) notifies matching subscribers and stamps `published_at` |
| `POST /api/content/newsletter/subscribe/` + `GET …/confirm/?token=` | public | Double opt-in by topic; SMS only if explicitly opted in |
| `POST /api/content/contact/` | public | Contact / volunteer / media enquiries into the staff queue |
| `GET /api/content/resources/` · `legal-cases/` | public read / staff write | FoRB library, press archive, judgements (2016 registration case, 2019 High Court ruling, 2022 Ndichu petition…) |
| `GET /api/content/media-kit/` | public | Boilerplate, contacts, downloadable assets for journalists |
| `GET /api/content/feed.xml` | public | RSS of published articles |

**Job:** `weekly_digest` (weekly; deduped per week).

## shop — merchandise on the same rails

**Owns:** products and orders. **Models:** `Product`, `Order`.

Checkout creates an order then an STK payment (`purpose=shop`,
`external_ref` = order reference); the `payment_paid` receiver marks the
order paid and decrements stock. Public order tracking by
reference+phone; staff order list. Catalogue launches empty — add
products in Django admin.

## analytics — one honest dashboard

**Owns:** nothing; reads everything. `GET /api/analytics/dashboard/`
(staff, `?days=` 1–365) returns member counts, paid totals by purpose,
initiated→paid funnels for memberships and donations, upcoming events
with RSVP/waitlist pressure, subscriber/enquiry/shop counts.
`monthly_report` prints/ emails (to `AIK_REPORT_EMAILS`) a plain-text
digest for management.

## core — shared foundations

KE phone normalisation (`07…/+254… → 254…`), `TimeStampedModel`,
`AuditLog` (money/member exports and status changes are audited).
Platform health: `GET /api/health/` lists services and docs location.


## tracking — first-party visitor analytics

**Owns:** consented visitor events. Raw IPs are never stored (daily-salted
hash only), bots are dropped, raw events are purged after 365 days
(`purge_tracking_events`, monthly cron).

| Endpoint | Who | Description |
|---|---|---|
| `POST /api/tracking/events/` | public beacon | Batched ingestion (consent-gated frontend beacon in `src/tracking/tracker.ts`) |
| `GET /api/tracking/stats/?days=` | staff | Unique visitors/sessions, top pages/referrers/campaigns, devices, join/donate/petition/media funnel |
| `GET /api/tracking/events/list/` | staff | Raw event explorer (hashed IPs only) |

## petitions — advocacy with strong verification

**Owns:** petitions AIK leads/endorses and their signatures. Signing
requires name + national ID + a 6-digit OTP to phone/email; the ID number
is stored **only** as an HMAC hash unique per petition (masked `••••last4`
everywhere in staff UI/API), with a one-time withdraw token for the signer.

| Endpoint | Who | Description |
|---|---|---|
| `GET /api/petitions/petitions/` | public | Live/closed petitions with verified signature counts + progress |
| `POST /api/petitions/request-otp/` | public | Sends the verification code (SMS/email via notifications) |
| `POST …/petitions/<slug>/sign/` | public | Confirms signature after OTP; deduped by hashed ID |
| `POST …/petitions/<slug>/withdraw/` | signer | Withdraw with the one-time token |
| staff CRUD + `GET /api/petitions/signatures/` + `…/export/` | Petitions Officer/Super | Manage, publish (notifies subscribers/members), masked exports (full export = superuser + reason, audited) |
| `GET/POST/DELETE …/petitions/<slug>/attachments/` | public read / Petitions Officer | Supporting material per petition: uploaded documents/audio/video/images or external blog/video links, shown on the public petition page |

## media — library of books, podcasts, programmes…

**Owns:** the media catalogue (hybrid: external embeds/links by default,
uploads for AIK-owned files served from the `media_data` volume).

| Endpoint | Who | Description |
|---|---|---|
| `GET /api/media/items/` | public (members items for signed-in users) | Books, podcasts, playlists, masterclasses, courses, conference recordings, programmes, articles, video/audio/documents — with Created vs Endorses badges |
| `POST /api/media/items/<slug>/play/` | public/members per access | Records a play, returns embed/file/external URL |
| staff CRUD (multipart uploads) | Media Manager/Content Editor/Super | Publish, feature, gate by access |

## analytics (extended)

`GET /api/analytics/dashboard/?days=` now also returns per-fund
raised/spent/progress, verified expense totals + awaiting-verification
count, new pledges by kind, visitor stats, live petitions with signature
counts, and media plays — the single staff overview across every
user-facing service. `monthly_report` includes all of it.


## staff security & accounts (core)

| Endpoint | Who | Description |
|---|---|---|
| `POST /api/auth/staff/` | staff candidates | Step 1: password — or Google credential (GIS ID token). Always returns an OTP/TOTP **challenge**, never a token directly |
| `POST /api/auth/staff/verify/` | staff candidates | Step 2: email code, authenticator TOTP, or single-use backup code → DRF token |
| `GET/POST /api/auth/staff/security/` | staff | `setup`/`confirm`/`disable` authenticator TOTP (confirm returns one-time backup codes); status incl. codes remaining |
| `GET/POST /api/auth/staff/invites/` · `POST …/invites/accept/` | Super Admin / invitee | Email invitations with named roles (7-day links to `/staff?invite=…`); acceptance sets a 12+ char password |
| `GET/PATCH /api/auth/staff/directory/` | Super Admin | Staff directory: assign roles (single or multiple), pause/restore access |

Google sign-in verifies the ID token server-side against
`GOOGLE_OAUTH_CLIENT_ID` (frontend: `VITE_GOOGLE_CLIENT_ID`) and only for
existing staff emails; a second factor is still required afterwards.

## analytics charts

`GET /api/analytics/timeseries/?days=` returns zero-filled daily series
(paid KES, initiated payments, new members, page views, petition
signatures, verified spend) feeding the staff portal's line/bar/donut
charts alongside the dashboard funnels.

## events — two standing meetings

Atheist Wednesday (weekly, Wed 22:00 EAT) and The Godless Corner
(fortnightly, Sun 16:00 EAT) are **single template rows** updated in
place: `next_occurrence_at` rolls forward automatically (hourly refresh
via `generate_recurring_events` / `POST /api/events/refresh-recurring/`)
and both `current_tracking_id` and `analytics_tracking_id` are renewed
per edition; RSVPs stamp the edition they booked. Legacy per-instance
events are archived (`is_archived`) and hidden from public lists.

## article editor & design system

Staff → Articles & Blog is a Substack/Medium-style editor: formatting
toolbar (bold/italic/headings/lists/**quotes**/numbered sections/
dividers), live preview, cover-image + attachment uploads, explicit
**Save draft vs Publish**, and editing of any previously published
article. Per-article design controls — theme colour (navy/orange/sepia/
slate), heading & body fonts, font scale, section divider style,
auto-numbered `##` sections, paragraph indentation — plus structured
**author bio, appendix, references and footnotes** sections, all rendered
by the public article view (`ArticleBody`).

## inbox (website vs email)

Staff → Inbox separates **Website queries** (contact/volunteer forms,
`Enquiry`) from **Email** (`InboundEmail`, tab-filtered): inbound mail
arrives via the signed webhook (`POST /api/content/email-ingest/`,
`X-AIK-Inbound-Secret`) or the IMAP poller
(`fetch_email_queries`, deduped by Message-ID), and can be marked handled
from the portal.

## CMS pages & hero (`content`)

`GET /api/content/pages/<key>/` serves active hero slides (image/video,
title/text/CTA carousel) and visible sections for a page; staff manage
them in Portal → Articles & Blog → Pages (hero slides) with
`seed_cms_content` providing researched drafts (philosophy, Humanists
International affiliation, achievements timeline) that stay hidden until
AIK approves/publishes them.

## Shop (advanced)

Categories, multi-image products, verified reviews, discount codes
(percent/fixed, windows, usage caps, minimum spend), bundles/packages,
and an order workspace (status pipeline, carrier/tracking, buyer
messages via notifications). `GET /api/shop/stats/` feeds sales charts
by product/category plus review ratings. Creation flows are multi-step
wizards with review; uploads go to Cloudinary when configured
(`POST /api/media/cloudinary-signature/` signed params), else local
storage — the same uploader powers media, events, petitions and products.

## Roles & mandatory onboarding (`core`)

`GET/POST /api/auth/staff/roles/` stores a tap-to-select matrix
(service × view/create/edit/delete/export/verify/send/publish/upload…)
per role and compiles it onto the role's Django permissions;
`GET /api/auth/staff/my-permissions/` returns the effective matrix.
Invited staff must: accept invite → set password → confirm email OTP →
**complete TOTP setup** (portal stays on Security until done) before
full access. `GET/PUT /api/auth/staff/site-settings/` manages public
feature toggles (maintenance, registrations, donations, shop,
petitions, tracking); `GET /api/auth/site-settings/public/` is the
public read. Provider tests live under `/api/notifications/providers/test/<kind>/`.

## Team chat (`chat`, WebSockets)

Channels + Redis (Compose `redis` service, `REDIS_URL`); `ws/chat/?token=`
authenticates staff, joins the team channel and DM-pair groups.
REST mirrors (`/api/chat/conversations|messages|unread/`) power the
portal Chat section with read receipts and unread badges; broadcasts
degrade gracefully to polling if the broker is unreachable.

## Tracking v2 — visits, devices, form abandonment

A **visit** is one session per device (30-minute inactivity rotation,
stable per-device ID): page views attach to their visit
(`is_visit_start` on the first event). Dashboard headline metrics are
**Visits** and **Unique devices**. Form funnels emit
`form_start/step/error/abandon/complete` with reason codes
(`closed_tab`, `network_offline`, `idle_timeout`, submit failures) and
step reached — never field values (server-side metadata allowlist).

## Articles: detail, likes, comments (`content`)

Articles are addressable by slug (`GET /api/content/articles/<slug>/`,
ids still accepted for the staff editor). `POST …/<slug>/like/`
(device-keyed toggle), `GET/POST …/<slug>/comments/` (threaded, one
level), and staff moderation at `/api/content/article-comments/`.
The public article page (`/news/<slug>`) renders the TipTap HTML
(sanitised server-side with bleach; legacy markdown still supported)
with byline authors, like/share actions and threaded comments.
Excerpts on `/news` are always stripped to clean text — never raw
markup. The staff editor is a Substack-style TipTap canvas with a
selection bubble menu, inline title/subtitle/author chips, autosave
drafts, and a Continue step for design/structure/publish settings.

## Mandatory staff onboarding & system info (`core`)

Invited staff receive a token after email-OTP sign-in, but
`MandatorySetupTokenAuthentication` rejects every non-security API with
`403 {setup_required: true}` until TOTP setup is completed and
`must_setup_2fa` clears — the portal UI mirrors this by locking
navigation to Security. `GET /api/auth/staff/system-info/` (super-admin)
reports version, database, applied migrations and models per service
for the Settings page.

## Event RSVPs & Google Calendar

Website RSVPs are a multi-step popup (details → review → payment →
ticket). Free events confirm instantly; paid events
(`Event.price_ksh > 0`) start `pending_payment` with an STK Push for
price × (1 + guests) via the payments service (`purpose=event`), and
confirm on the Daraja callback — failures stay pending and can be
retried from the popup. Tickets and confirmations carry a
**Google Calendar** deep link (`google_calendar_url`, also on the
public event cards) plus the `.ics` download. Full events waitlist
without charging.

## This iteration

- **Feature toggles enforced publicly:** `maintenance_mode` gates the
  whole site (staff portal exempt), `registrations_open` /
  `donations_open` / `shop_open` / `petitions_open` disable their flows
  with explanatory notices, `tracking_enabled=false` forces
  essential-only tracking. Membership fees are public at
  `GET /api/memberships/fees/`.
- **Petition updates:** staff post progress updates (optionally emailed
  to opted-in verified signers); they render as a timeline on the
  public petition page and inside the petition payload.
- **Chat:** own-message deletion (REST + UI), file attachments via the
  shared uploader (Cloudinary or local), unread badges.
- **Role enforcement:** the tap-to-select matrix compiles to Django
  permissions and is enforced on exports, order notifications,
  template test-sends and article publishing; legacy group-only staff
  keep broad access until a policy is saved for their role.
- **Editor:** word count/read time, slash insert menu, paste/drop
  images, floating Settings button, and CSS-counter section numbering
  in the canvas when enabled.

## Detail pages & engagement

Events (`/events/<slug>`), products (`/shop/<slug>`), media
(`/media/<slug>`), petitions (`/petitions/<slug>`) and articles
(`/news/<slug>`) all have dedicated detail pages addressable by slug
(IDs still work for staff APIs). Articles carry a reading-progress bar,
read time and view counts; likes are per-device toggles and comments
are threaded with staff moderation. Event detail reuses the RSVP
wizard (free instant ticket or paid STK confirmation) and Google
Calendar deep links. The staff Security section shows the audit trail
(`GET /api/auth/staff/security-audit/`); notifications can be retried
per-message from the outbox; members carry an optional staff-set
`role_title` shown in the portal.

## Profile & chat v2

- **My Profile** (`/staff` → System → My Profile): staff update first/
  last name, email, phone and bio (`GET/PATCH /api/auth/staff/profile/`),
  see their roles, society-membership link and security summary, and
  rotate their sign-in token (`POST /api/auth/staff/rotate-token/`).
- **Team chat** is a WhatsApp-style two-pane workspace: conversation
  list with avatars, last-message preview, unread badges and search;
  bubbles with day separators, reply quotes, forwarded labels,
  read ticks, image/video/audio rendering and file chips
  (PDF/Word/PowerPoint/desktop files via the shared uploader);
  reply, forward-to-conversation, voice-note recording, typing
  indicators and own-message deletion over WebSocket + REST.

## Cart, history & mandatory staff 2FA

- **Cart checkout** (`POST /api/shop/checkout-cart/`): one STK Push for
  the whole cart (products and/or bundles, one discount code), orders
  created per line sharing the payment; stock decrements and discount
  usage apply once when paid. Buyers track progress at
  `GET /api/shop/history/?email=&phone=` (paid → processing → shipped
  → delivered, carrier + tracking code).
- **Mandatory TOTP**: every staff account without an authenticator is
  locked to the Security endpoints by
  `MandatorySetupTokenAuthentication` until setup completes; the
  portal mirrors this with its forced-setup gate.
- **Google + mail activation**: `GOOGLE_CLIENT_ID` in `.env` feeds both
  the API (`GOOGLE_OAUTH_CLIENT_ID`) and the web build
  (`VITE_GOOGLE_CLIENT_ID` build arg) for GIS sign-in; SMTP settings
  (`EMAIL_HOST/PORT/USER/PASSWORD`, TLS on 587 / SSL on 465) auto-select
  the SMTP backend when `EMAIL_HOST` is set. Compose passes `.env`
  into the API container via `env_file`.

## Researched public content

The About page (`/about`) and Home carry researched, source-linked
sections: the seven Amsterdam Declaration (2002) fundamentals, AIK's
milestones (2016 registration under Cap 108, suspension quashed,
2017 Humanists International associate membership, Sep 2022
deregistration petition dismissed Dec 2024, Oct 2025 UN Human Rights
Council statement), the relevant Constitution articles (8, 27, 32, 33,
36), and Humanists International resources (Case of Concern, Freedom
of Thought Report/podcast, FoRB Good Practice Guide) — most seeded via
`seed_cms_content` as CMS sections/resources staff can edit in
Portal → Pages & Hero. Note: list filtering/search across the API
requires `django-filter` (installed; `DEFAULT_FILTER_BACKENDS`).

## Why AIK Exists (researched evidence page)

`/why` is a source-linked evidence page: Kenyan cases (Shakahola
convictions, Religious Organisations Policy 2024, the Ndichu
deregistration petition dismissed Dec 2024), harm evidence (Royal
Commission abuse data, KDHS 2022 GBV/FGM with the nuance that 96%
say religion does not require FGM, religiosity–vaccination
association studies, slavery/divine-command critique), benefits
without belief (Pew happiness research, secular-nation wellbeing),
Pew 2025 demographics for Kenya (85.7% Christian, 10.9% Muslim,
1.6% unaffiliated ≈840k) and the world (unaffiliated 24.2% and
growing via switching), a for-and-against steelmanned arguments
table, and a transparency box on standpoint, biases and limits.
Matching research resources are seeded into the library.
