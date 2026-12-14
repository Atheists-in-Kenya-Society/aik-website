# AIK Website Improvement Plan — Atheists In Kenya Society

> Source site: https://www.atheistsinkenya.org/ (WordPress/WooCommerce)
> Local repo: `/home/peter/Desktop/aik-website` (currently README only — greenfield)
> Status: PLAN ONLY. No code changes made. Move this file into the repo
> (e.g. `docs/WEBSITE-IMPROVEMENT-PLAN.md`) in the first build session.
> Date of audit: 14 Dec 2026

## 1. Decisions already made by AIK

| Decision | Choice |
|---|---|
| M-Pesa method | **Direct Safaricom Daraja** (not aggregator) |
| Build order | **Payments first** — #1 Membership + #2 Donations, then Events, Admin, Newsletter |
| Event RSVP | **Keep Google Forms, sync responses to the website DB** |
| Platform | **Unanswered.** This plan assumes *stay on WordPress and extend it* (preserves blog/SEO/content). Confirm before build. |

## 2. The original 5 asks (restated)

1. **Membership registration** — simple multi-step process + STK Push for the registration fee.
2. **Donations** — M-Pesa STK Push automatically after the donor enters an amount; cards as alternative.
3. **Events RSVP** — Google Forms synced to DB, automatic SMS/email reminders, confirmation/ticket with event details.
4. **Management side** — staff/admin portal for AIK management staff.
5. **Newsletter + weekly blog** — publish on the platform and notify members of new articles/newsletter content.

## 3. Audit findings — evidence from the live site

### Conversion blockers
- `/membership/` has **no form and no fee** — it only links to Terms and Donate. Terms say fees are "as determined by the Society" but no amount is published anywhere.
- `/donate/` is static text: Paybill 522533 / Acct 8009666, a personal Till (+254 717 110066, named individual), PayPal link, bank details. The donor must copy numbers manually; AIK gets no automatic record or confirmation.
- `/events/` RSVP is "WhatsApp +254 799 919 666" — no database, no reminders, no ticket, no capacity count.
- `/volunteer/` and `/contact-us/` have **no forms at all** — text only, despite Volunteer being a primary CTA.
- Many buttons incorrectly link to `/donate/` (e.g. "learn more", "our story", "connect - share - have fun" on Events) — broken conversion paths and confusing UX.

### Credibility / content hygiene
- Homepage still shows **theme-template filler portfolio items** (e.g. "Ben Saunders, Wi.Help's Young Campaigner", "Challenges of Growing Mulanje Cedar", "America wasn't so beautiful before EPA") — unrelated to AIK.
- Impact counters on the homepage are all **0** (Volunteers, People Helped, Funds Collected `$0`) — undermines trust at the exact moment of asking for donations.
- Team page social links are placeholders (`facebook.com`, `twitter.com/?lang=vi` generic) for every team member.
- Blog excerpts have copy-paste errors (e.g. the Marie Stopes judgement post shows a Kadhi Courts excerpt); category list has sprawled to 50+ mostly single-post categories plus "Uncategorized".
- Press Statements page has duplicates (same Ebola statement listed for both April and May 2026) and is a long unsearchable PDF list.
- Shop page says "coming soon" but is linked site-wide in the footer; cart icon shows `$0.00` everywhere; blog Gallery widgets render empty.
- Contact page WhatsApp group link and phone are present, but no map, no office hours, no enquiry form.

### Performance / accessibility (measured 14 Dec 2026)
- Homepage HTML ≈ **222 KB**, **141 CSS/JS assets**, **127 `<script>` tags**.
- **26 of 30 images** have missing/empty `alt` text (screen readers + SEO loss).
- Viewport is `maximum-scale=1.0` — **blocks pinch-zoom**, an accessibility failure.
- 12 `href="#"` placeholder links on the homepage alone.
- No security headers observed on responses (no HSTS/CSP/X-Frame-Options set).

### What is already good (keep)
- Meta description + Open Graph tags present on homepage.
- Blog is actively publishing statements/news; Legal page has real case history (Petition 307 of 2016, E447 of 2022) with judgement PDFs — a strong advocacy asset, currently buried.
- WhatsApp community (~0799 919 666) is the de-facto engagement channel — the plan should complement, not fight, it.

## 4. Additional improvements (beyond the original 5)

### 4A. Trust & credibility cleanup [Quick wins, Phase 1]
- Remove/replace template portfolio filler with real AIK work (Legal, FoRB, outreach, events photos).
- Replace `0` counters with real figures or remove the counter block.
- Fix all placeholder social links (team + footer); fix buttons that wrongly point to `/donate/`.
- Fix blog excerpt errors; consolidate categories to ~10 editorial topics + tags; remove "Uncategorized".
- Deduplicate and make Press Statements searchable/filterable by year/topic with PDF titles/dates.
- Hide Shop + cart until launched, or launch it properly (see 4I). Remove empty Gallery widgets.

### 4B. UX & conversion
- Sticky mobile CTA bar: **Join / Donate / Events** (most traffic is mobile).
- Click-to-WhatsApp buttons with pre-filled context ("Hi AIK, I'd like to RSVP for Godless Corner…", "…join AIK…", "…volunteer…") instead of bare phone numbers.
- Real **contact form** (name, email/phone, topic routing: membership, media, legal help, general) + map pin for Summit House + office hours.
- Real **volunteer application form** (role interests, skills, availability) feeding the admin portal (§5 Phase 3).
- FAQs: *What is atheism?* (expand existing), *How do I join & what does it cost?*, *Is my donation/membership private?* — privacy reassurance is critical for this community: discreet SMS/email wording, opt-in only for any public listing, anonymous donation option.
- Add a proper **member login / My Account** experience: profile, membership status & expiry, download receipts, my event tickets, communication preferences (SMS/email/WhatsApp opt-ins separately).

### 4C. SEO & discoverability
- Verify XML sitemap is generated and submitted to Google Search Console (robots.txt currently has no Sitemap line).
- Schema.org structured data: `NGO/Organization`, `Event` (auto from events), `Article` (blog), `BreadcrumbList`.
- Unique titles/meta per page type; descriptive image filenames + alt text; internal linking Legal ↔ Blog ↔ Press ↔ FoRB resources.
- Google Business Profile kept consistent (name, Summit House address, phone) for local search.
- Press-statement PDFs given text-friendly filenames/titles so they are findable, not just linkable.

### 4D. Performance
- Target Core Web Vitals: LCP < 2.5s, INP < 200ms, CLS < 0.1 on mobile.
- CDN + full-page cache (e.g. Cloudflare), image compression/WebP + responsive sizes, lazy-load below-fold media and YouTube embeds.
- Plugin/script audit: 127 scripts is the symptom — remove unused WooCommerce/theme bloat if Shop stays dormant.

### 4E. Accessibility & inclusion
- Remove `maximum-scale=1.0`; add alt text; ensure keyboard navigation, visible focus, sufficient contrast.
- Plain-language summaries on key pages; consider a Kiswahili version of Join/Events/Contact in a later phase.

### 4F. Security, reliability, compliance
- Security headers (HSTS, CSP, X-Content-Type-Options, frame protection), 2FA for all staff accounts, login rate-limiting, update/patching cadence.
- Automated backups with a **tested restore**, uptime monitoring, staging copy for changes.
- Kenya Data Protection Act 2019: consent at collection (already promised in Membership Terms §6 — now actually enforce it), purpose-limited use, no public member lists, data-retention/export/delete process in admin.
- Daraja callbacks/webhooks: HTTPS only, signature/shared-secret verification, idempotency keys, full audit log.

### 4G. Member lifecycle (extends #1)
- Renewal reminders (30d / 7d before expiry) with one-tap STK Push renewal link by SMS/email.
- Lapsed-member reactivation flow; membership card/ID (digital) issued on payment.
- Member communications preferences honoured across SMS, email, WhatsApp.

### 4H. Events expansion (extends #3)
- Month calendar view of upcoming events; **Add to Calendar** (.ics / Google) download on confirmation.
- Recurring-event auto-creation (Godless Corner monthly, Atheist Wednesday weekly) with per-edition RSVP form link.
- Venue info block (map, parking, "carry ~KSh 1,000 for your own drinks"), capacity + waitlist.
- Post-event: attendee thank-you with photo/recap blog prompt; event gallery.
- Zoom link for Atheist Wednesday delivered only in confirmation/reminder messages (not public), to reduce trolling/Zoombombing.

### 4I. Fundraising & shop (extends #2)
- Campaign pages (e.g. Legal Defence Fund) with a progress bar driven by the real payment ledger in admin — not hand-typed numbers.
- Recurring monthly giving option where Daraja/product allows; otherwise "donate again" one-tap SMS link.
- Diaspora path: keep PayPal; add card PSP decision (Phase 0).
- Transparency page: annual report / certificate of registration (already exists) + funds-raised figures from ledger.
- **Shop decision:** either launch merch via WooCommerce reusing the same STK engine, or remove from navigation until ready. No third option.

### 4J. Content & advocacy hub (extends #5)
- FoRB / Legal resource library: filterable documents, cases timeline (2016 registration → 2019 High Court → 2022 Ndichu petition dismissal → present).
- Media/press kit page: logo, boilerplate about AIK, contact for journalists, downloadable statements.
- RSS feed promotion, author pages (replace generic "admin"), related-article blocks, share buttons with proper OG images per post.
- Newsletter: double opt-in subscribe, topic preferences, weekly digest automation, archive page; SMS only to opted-in members (cost control).

### 4K. Analytics & operations
- GA4 + Search Console; funnel tracking: visit → join form → STK prompt → paid; donate funnel likewise; event RSVP → attended.
- Admin monthly auto-report: new members, renewals due, donations total, event attendance, newsletter growth.
- Error/delivery monitoring for SMS/email/Daraja callbacks (failed STK prompts list for follow-up).

## 5. Phased delivery plan

### Phase 0 — Access & prerequisites (blocks everything)
- [ ] Confirm platform: WordPress extension (assumed) vs rebuild.
- [ ] Daraja production: consumer key/secret, STK shortcode/passkey, confirm Paybill 522533 enabled for Lipa Na M-Pesa Online; HTTPS callback URL reachable.
- [ ] Membership fee schedule: amount(s), tiers, renewal period, grace period. (Publish on site.)
- [ ] Card PSP decision (PayPal only vs + card gateway) — Daraja covers M-Pesa only.
- [ ] SMS provider + Sender ID (e.g. Africa's Talking/Twilio); SMTP/email provider.
- [ ] WP admin + hosting access; Google Forms/Sheets ownership; GA/Search Console ownership.
- [ ] Retire personal Till for public donations; route everything via org Paybill.

### Phase 1 — Payments foundation + #1 Membership + #2 Donations (+ quick wins)
Shared engine: Daraja OAuth → STK Push → callback verification → idempotent ledger entry (receipt code, amount, phone, status Paid/Pending/Failed/Cancelled) → SMS+email receipt → reconciliation export. Status polling/"check payment" for abandoned prompts. Sandbox before production.

- #1 Multi-step form: (1) personal → (2) contact + consent → (3) membership type/fee + Terms acceptance (logged) → (4) review → STK Push → account + Member ID on confirmed callback; resumable if payment fails.
- #2 Donation form: presets + custom amount → immediate STK Push → card/PayPal fallback → receipt → donor ledger; manual Paybill kept as fallback text only.
- Quick wins from §4A/4E: filler portfolio, zero counters, placeholder links, wrong `/donate/` buttons, viewport zoom, top-image alt text, hide Shop/cart dormancy.
- Acceptance: sandbox success/cancel/timeout/wrong-PIN all handled; nobody activated without confirmed callback; every payment traceable to a receipt code.

### Phase 2 — #3 Events (Google Forms → DB) + engagement forms
- Google Form → Sheet → Apps Script/scheduled sync → signed webhook → upsert attendee (phone+email+event dedupe).
- Instant confirmation SMS/email with ticket code/QR + Add-to-Calendar; reminders T-24h and T-2h; Zoom link only in messages; capacity/waitlist; check-in list.
- Calendar view, recurring events, venue block (§4H). Test on one live Godless Corner before full rollout.
- Contact form + volunteer application form (§4B) into the same DB/admin.

### Phase 3 — #4 Staff portal + member self-service + analytics
- Role-based admin: Super Admin, Membership, Events, Finance, Content Editor, Auditor (read-only).
- Screens: members (search/filter/export, status, expiry), finance ledger + failed-payment follow-ups, donors, events/attendees, volunteers, subscribers; full audit log.
- Member portal: profile, receipts re-download, renewal via STK link, tickets, comms preferences (§4B/4G).
- GA4/Search Console + funnel dashboard + monthly auto-report (§4K).

### Phase 4 — #5 Newsletter/blog + content hub + shop decision
- Subscribe (double opt-in), publish-triggered email alerts, weekly digest cron, SMS only to opt-ins, newsletter archive (§4J).
- FoRB/Legal library, press kit, press-statement search/filter, author pages, RSS.
- Launch Shop on the payment engine **or** remove it from nav (§4I).

### Ongoing
- Performance/security/backups cadence (§4D/4F), case-law and statement publishing rhythm, quarterly content/SEO review.

## 6. Proposed repo layout (for the build session)

```
/home/peter/Desktop/aik-website/
  README.md
  docs/WEBSITE-IMPROVEMENT-PLAN.md   <- this file
  docs/daraja-runbook.md              <- callback setup, sandbox testing, go-live checklist
  docs/content-migration.md           <- category consolidation, press archive mapping
  wp-content/plugins/aik-core/        <- membership, donations, events sync, admin screens
  .env.example                        <- Daraja/SMS/SMTP keys (real values NEVER committed)
  deploy/                             <- staging/production notes, backup/restore steps
```
All secrets via environment/host config. Daraja keys must never enter git.

## 7. Open questions for AIK (needed to finalise estimates)

1. Platform confirmation: extend WordPress (assumed) or rebuild custom?
2. Membership fee: amount, tiers (individual/student?), renewal period?
3. Daraja production credentials available now, or application pending?
4. SMS provider preference and Sender ID registered?
5. Cards: PayPal only, or add a card PSP (Stripe/Intasend/Flutterwave)?
6. Newsletter provider: Mailchimp / ConvertKit / SendGrid / other? Any existing list to import?
7. Who are the Phase 3 admin users and their roles?
8. Shop: launch merch soon, or hide until ready?

## 8. Risks & mitigations
- **Google Forms sync fragility** (no native webhook): mitigate with Sheet-based sync + one live-event pilot; keep WhatsApp RSVP fallback.
- **Daraja callback downtime** = lost activations: idempotent retries, status polling, "pending payments" follow-up list, uptime monitoring.
- **Privacy sensitivity** of this membership: opt-in everything, discreet message wording, no public directories by default.
- **Scope creep from §4:** quick wins are bundled in Phase 1; everything else is explicitly later phases — do not block payments on redesign.
