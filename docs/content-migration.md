# Content migration & cleanup checklist

Derived from the audit of https://www.atheistsinkenya.org/. Apply in
the new stack (React pages + Django admin / content service). The new
frontend already implements Join/Donate/Events/News/Contact pages, so items
below about replacing old page content become: point DNS/launch at the new
web service and migrate the kept copy. Tick off as done.

## Quick wins (Phase 1, ~1–2 hours)
- [ ] Homepage: remove/replace template portfolio filler (“Ben Saunders…”,
      “Mulanje Cedar…”, “EPA…”, “We Need to Plant More Trees…”) with real AIK
      work (Legal, FoRB, outreach, events).
- [ ] Homepage counters: replace `0 / $0` with real numbers or delete the block.
- [ ] Remove/hide the dormant Shop + `$0.00` cart from nav/footer until launch
      (or launch it deliberately in Phase 4).
- [ ] Fix buttons that point to `/donate/` but say “learn more”, “our story”,
      “connect - share - have fun”: point each CTA at its real destination.
- [ ] Team page: replace placeholder social URLs (`facebook.com`,
      `twitter.com/?lang=vi`) with real profiles or remove the icons.
- [ ] Blog: fix wrong excerpts (e.g. Kadhi Courts text on the Marie Stopes
      post); set proper author names instead of generic “admin”.
- [ ] Press Statements: remove duplicates (same Ebola PDF under April and May
      2026); check every PDF link opens.
- [ ] Membership page: publish the actual fee(s) once confirmed (Phase 0),
      the new web service's Join page already implements this (+ Terms link).
- [ ] Donate page: the new web service's Donate page does this; keep PayPal/bank/manual
      Paybill below as fallback; remove the personal Till once STK is live.
- [ ] Events page: the new web service's Events page does this; keep Godless Corner /
      Atheist Wednesday blocks below; RSVP buttons link to the event's
      Google Form (the form ID lives in AIK → Events & RSVPs).
- [ ] Contact/Volunteer/Newsletter forms exist in the new frontend (Contact + News pages).
- [ ] Remove empty Gallery widgets from the blog sidebar.

## Taxonomy tidy-up
- [ ] Consolidate 50+ blog categories into ~10: Statements, Legal, FoRB,
      Politics, Elections, Science, Community Events, Media, Opinion, Updates.
      Move single-use names (e.g. a politician's name, “Artemis II…”) to tags.
- [ ] Clear “Uncategorized” (assign or delete the category).

## SEO / technical content tasks
- [ ] Install/verify an SEO plugin (Yoast/Rank Math): XML sitemap on,
      submit to Google Search Console; add the Sitemap line to robots.txt.
- [ ] Add alt text (26 of 30 homepage images currently have none) and
      rename files descriptively (`godless-corner-nairobi.jpg` etc.).
- [ ] Remove `maximum-scale=1.0` from the theme viewport meta (blocks zoom).
- [ ] Unique meta titles/descriptions per page; OG image per post type.
- [ ] Keep Google Business Profile identical to footer (Summit House,
      +254 799 919 666).

## Media handling
- [ ] Compress/resize uploads (WebP via the SEO/perf plugin), lazy-load
      below-fold images and YouTube embeds.
- [ ] Press-statement PDFs: consistent filenames (YYYY-MM-topic.pdf).

## Standing publishing rules (from Phase 4)
- New blog/statement → check excerpt + category + OG image before publishing;
  newsletter alert is triggered from the post (see plan §4J).
- Never publish member lists, attendee lists or phone numbers publicly.
