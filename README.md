# aik-website

Website services for the **Atheists In Kenya Society**
(https://www.atheistsinkenya.org/).

Implemented from [`docs/WEBSITE-IMPROVEMENT-PLAN.md`](docs/WEBSITE-IMPROVEMENT-PLAN.md)
as a **service-oriented stack: React + TypeScript frontend, Python (Django
REST Framework) backend services, PostgreSQL — all containerised with Docker.**
(The plan's original WordPress assumption was superseded; the earlier
WordPress/PHP implementation is preserved untouched under `legacy/wordpress/`.)

## Architecture

```
docker-compose.yml
├── web     React + TypeScript (Vite build, served by nginx)
│           └─ proxies /api/* → api service
├── api     Django REST Framework — one project, service apps:
│   │   apps/payments      Daraja STK Push, payment ledger, donations,
│   │                      Daraja callback → `payment_paid` signal
│   │   apps/memberships   multi-step applications, activation on payment
│   │   apps/events        events, Google Forms sync, tickets, reminders
│   │   apps/notifications SMS/email outbox + providers
│   │   apps/content       articles/blog, newsletter, contact/volunteer,
│   │                      FoRB/legal/press resources, media kit, RSS feed
│   │   apps/shop          products + orders (STK via payments service)
│   │   apps/analytics     staff dashboard funnels/totals, monthly report
│   │   apps/core          phone utils, audit log, base models
│   └─ services talk via service layers (`services.py`) and Django signals —
│      each app can be split into its own deployable service later.
└── db      PostgreSQL 16
```

## Run it (Docker, the only supported way locally)

```bash
docker compose up --build          # web :5173 · api :8000 · db :5432
docker compose exec api python manage.py createsuperuser   # staff account
```

- Frontend: http://localhost:5173 — real paths throughout: `/join` `/donate` `/events` `/petitions` `/media` `/resources` `/team` `/news` `/shop` `/contact` `/portal`, and the staff management portal at **`/staff`** — a standalone sidebar workspace (unique icon per section, charts, visitors, funds/expenses, petitions, media, advanced article editor) with public navigation hidden while inside; its **Preview website** switcher returns to the public site. Staff sign-in is challenge-based (password or Google → email OTP/TOTP + backup codes), with email invitations and role management for Super Admins.
- API health: http://localhost:8000/api/health/
- Staff login (web “Staff” page): username/password → token from
  `POST /api/auth/token/`, then sent as `Authorization: Token …`

Configuration is environment-only (see `.env.example`); `docker-compose.yml`
passes Daraja/Google/SMS variables through from your shell or a local `.env`.

## API documentation

Descriptive service reference: [`docs/SERVICES.md`](docs/SERVICES.md).
Interactive OpenAPI/Swagger UI once running: http://localhost:8000/api/docs/
(schema JSON at `/api/schema/`). The web UI uses the AIK logo palette —
orange `#F7941E` + deep navy `#1A114B` — with the logo in the header,
footer and favicon.

## Tests (in Docker)

```bash
docker compose run --rm -e DB_ENGINE=sqlite --no-deps api python manage.py test
# backend: 100 tests. Frontend type/build check runs inside the web image build:
docker compose build web
./scripts/verify.sh             # build + tests + boot + endpoint smoke checks
```

## Services & endpoints (base `/api/`)

| Service | What it does | Key endpoints |
|---|---|---|
| payments | Daraja STK Push + ledger; donations; callback | `POST payments/donations/`, `POST payments/daraja/callback/`, `GET payments/status/<checkout_id>/`, `GET payments/` (staff) |
| memberships | Multi-step join: draft → fee STK → activation + receipts | `POST memberships/draft/`, `POST memberships/apply/`, `GET memberships/<ref>/status/?phone=…`, `GET memberships/` (staff) |
| events | Events, Google Forms RSVP sync, tickets, T-24h/T-2h reminders, check-in | `GET events/events/`, `POST events/google-sync/` (secret), `GET events/attendees/` (staff), `POST events/attendees/check_in/` |
| notifications | Outbox for every SMS/email; providers (console email, Africa’s Talking SMS) | staff list + `dispatch_pending` action |
| content | Blog/articles, newsletter double opt-in, contact/volunteer enquiries, FoRB/legal/press resources, media kit, RSS | `GET content/articles/`, `POST content/newsletter/subscribe/`, `POST content/contact/`, `GET content/resources/`, `GET content/legal-cases/`, `GET content/media-kit/`, `GET content/feed.xml` |
| shop | Products + orders paid via the payments service (STK) | `GET shop/products/`, `POST shop/checkout/`, `GET shop/orders/` (staff) |
| analytics | Staff funnels/totals across all services | `GET analytics/dashboard/` (staff) |

Cron jobs (host cron → `docker compose exec api …`):
`send_event_reminders` (hourly) · `dispatch_notifications` ·
`send_renewal_reminders` (daily: 30d/7d + expire overdue) ·
`generate_recurring_events` (monthly) · `weekly_digest` (weekly) ·
`purge_tracking_events` (monthly retention) ·
`monthly_report` (monthly, emailed to `AIK_REPORT_EMAILS` when set).
First boot: `seed_roles` (staff groups) + `seed_funds` (coffee/media/
sponsorship/mission/legal funds).

## Go-live checklist

1. Production Daraja credentials for Paybill **522533** + callback URL
   `https://www.atheistsinkenya.org/api/payments/daraja/callback/`
   (details: `docs/daraja-runbook.md`). Sandbox-test first (shortcode 174379).
2. Confirm membership fees (`FEE_INDIVIDUAL_KSH` / `FEE_STUDENT_KSH`).
3. Set `GOOGLE_SYNC_SECRET` and paste `tools/google-apps-script-sync.gs`
   into each event’s response Sheet.
4. Configure `SMS_PROVIDER=africastalking` + Sender ID, and real SMTP (`EMAIL_BACKEND`).
5. Work through `docs/content-migration.md`; retire the personal Till.

No secrets belong in git — `.env` is git-ignored; production values live in
the deployment environment only.


## Plan phase status

| Phase | Item | Status |
|---|---|---|
| 0 | Prerequisites (Daraja prod, fees, SMS, SMTP) | Code ready; credentials/fees still to supply (see runbook) |
| 1 | #1 Membership STK + #2 Donations STK | ✅ Implemented + tested (sandbox) |
| 2 | #3 Events: Google Forms sync, tickets, SMS/email reminders, calendar, waitlist/cancel/promote, recurring generation, contact/volunteer forms | ✅ Implemented + tested |
| 3 | #4 Staff portal (all services, CSV, status mgmt, audit) + member self-service portal (profile/receipts/tickets/preferences/renewal) + analytics/monthly report + renewal reminders | ✅ Implemented + tested |
| 3+ | Unified staff management of **visitors, donations/funds, expenses, petitions, media** + first-party tracking service | ✅ Implemented + tested |
| 4+ | Petition signing (strong OTP + hashed-ID verification, public pages, launch notifications) + hybrid media library (books/podcasts/playlists/masterclasses/courses/recordings/programmes) + categorised giving (coffee, media team, sponsor-a-needy-athlete cases, mission, **in-kind pledges incl. books**) | ✅ Implemented + tested |
| 4 | #5 Newsletter/blog notifications + weekly digest + content hub (FoRB/legal/press/media kit/RSS) + Shop launch on payment engine | ✅ Implemented + tested |
| — | Audit quick wins: security headers (Django + nginx), content cleanup checklist | ✅ Code/docs; copy cleanup is an admin task (`docs/content-migration.md`) |
