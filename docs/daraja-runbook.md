# Daraja + integrations runbook (DRF stack)

## 1. Daraja STK Push — sandbox first

1. developer.safaricom.co.ke → app → sandbox Consumer Key/Secret; sandbox
   shortcode **174379** + its Lipa Na M-Pesa Online passkey.
2. Environment (`.env` / host env, never git):
   `DARAJA_BASE_URL=https://sandbox.safaricom.co.ke`, keys, passkey,
   `DARAJA_CALLBACK_URL=https://<your-host>/api/payments/daraja/callback/`
   (Docker: the `web` nginx proxies `/api/` to the `api` service, so the
   public callback goes through the web container on the same host).
3. `docker compose up --build`, open http://localhost:5173 → test **Join**
   and **Donate** with a sandbox number. Verify: STK prompt arrives, PIN
   completes, callback flips payment to `paid`, membership activates,
   SMS/email receipt rows appear in `apps.notifications` (SMS is `logged`
   until a provider is configured — that is expected in dev).
4. Failure paths: cancel (1032), wrong PIN, timeout — payment shows
   cancelled/failed, member stays `pending_payment`, retry from the form.

## Production

1. Confirm with KCB/Safaricom that **Paybill 522533** has Lipa Na M-Pesa
   Online enabled; obtain production key/secret/passkey.
2. In the Daraja portal set the callback URL above. Optional hardening:
   set `DARAJA_CALLBACK_KEY` and append `?aik_key=<key>` to the registered
   callback URL (endpoint rejects mismatches).
3. Set `DARAJA_ENV=production`, `DARAJA_BASE_URL=https://api.safaricom.co.ke`
   + production credentials in the deployment environment. Rebuild/restart:
   `docker compose up -d --build api`.
4. Smoke test with a small real donation; reconcile Daraja receipt vs
   Staff → Payments vs bank statement.
5. Remove the personal Till (+254 717 110066) from public pages — all money
   must land on the organisation Paybill for reconciliation.

Cards/PayPal: Daraja is M-Pesa only. Keep PayPal as the diaspora path or add
a card PSP later; it does not block go-live.

## 2. Google Forms → events service

1. Staff (Django admin or `POST /api/events/events/` as staff): create the
   event; note its numeric id and set `google_form_url`.
2. Create the RSVP Google Form → response Sheet → Extensions → Apps Script →
   paste `tools/google-apps-script-sync.gs`; set `EVENT_ID`, `SYNC_URL`
   (`https://<host>/api/events/google-sync/`), `SYNC_SECRET`.
3. Same secret in env: `GOOGLE_SYNC_SECRET=…`. Trigger: `onFormSubmit`.
4. Test RSVP: attendee row + ticket code created; confirmation SMS/email
   queued with the ticket; re-submitting the same phone+email reuses the
   ticket (dedupe). Hourly cron: `send_event_reminders` sends T-24h/T-2h
   messages once each. Check-in: `POST /api/events/attendees/check_in/`
   with `{"ticket_code": "AIK-XXXX-XXXX"}` (staff token).

## 3. SMS + email providers

Email: set `EMAIL_BACKEND` to your SMTP backend + SPF/DKIM.
SMS: `SMS_PROVIDER=africastalking`, `AFRICASTALKING_USERNAME/API_KEY`,
approved `SMS_SENDER_ID`. Without a provider, SMS rows are `logged`
(recorded in the outbox, visible to staff — never silently dropped).

## 4. Fees

`FEE_INDIVIDUAL_KSH` / `FEE_STUDENT_KSH` default to 1000/500 placeholders —
AIK must confirm real fees + renewal period before production.

## 5. Verification (all in Docker)

```bash
docker compose run --rm -e DB_ENGINE=sqlite --no-deps api python manage.py test
docker compose build web        # tsc --noEmit + vite build inside the image
docker compose up -d            # smoke: /api/health/, seeded staff login
```
