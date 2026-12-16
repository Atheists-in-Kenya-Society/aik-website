import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { ApiEvent } from "../api/types";
import ArticleBody from "../components/ArticleBody";
import type { Page } from "../App";

export default function Home({ go }: { go: (p: Page) => void }) {
  const [nextEvent, setNextEvent] = useState<ApiEvent | null>(null);
  const [slides, setSlides] = useState<Record<string, unknown>[]>([]);
  const [sections, setSections] = useState<Record<string, unknown>[]>([]);
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    api.publicPage("home").then((r) => { setSlides(r.hero_slides); setSections(r.sections); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (slides.length < 2) return;
    const t = window.setInterval(() => setSlideIdx((i) => (i + 1) % slides.length), 6000);
    return () => window.clearInterval(t);
  }, [slides.length]);

  useEffect(() => {
    api
      .listEvents()
      .then((r) => setNextEvent(r.results[0] ?? null))
      .catch(() => setNextEvent(null));
  }, []);

  return (
    <main>
      {slides.length > 0 ? (
        <section className="hero hero-cms">
          {(() => {
            const s = slides[slideIdx] ?? slides[0];
            return (
              <>
                {Boolean(s.video_url) ? (
                  <video className="hero-media" src={String(s.video_url)} autoPlay muted loop playsInline />
                ) : Boolean(s.image_url) ? (
                  <img className="hero-media" src={String(s.image_url)} alt="" />
                ) : null}
                <p className="eyebrow">{String(s.eyebrow ?? "")}</p>
                <h1>{String(s.title ?? "")}</h1>
                <p>{String(s.text ?? "")}</p>
                <div className="cta-row">
                  {Boolean(s.cta_url) && <a className="btn primary" href={String(s.cta_url)}>{String(s.cta_label ?? "Learn more")}</a>}
                  <button className="btn" onClick={() => go("join")}>Join AIK</button>
                  <button className="btn" onClick={() => go("donate")}>Donate</button>
                </div>
                <div className="hero-dots">
                  {slides.map((sl, i) => (
                    <button key={String(sl.id)} type="button" aria-label={`Slide ${i + 1}`}
                      className={i === slideIdx ? "hero-dot active" : "hero-dot"}
                      onClick={() => setSlideIdx(i)} />
                  ))}
                </div>
              </>
            );
          })()}
        </section>
      ) : (
      <section className="hero">
        <p className="eyebrow">Atheists In Kenya Society</p>
        <h1>Dedicated to equality for atheists and other non-religious Kenyans.</h1>
        <p>
          Registered in 2016 — the first and only atheist organisation in Kenya, and an associate
          member of Humanists International. We promote freedom of religion and belief, challenge
          discrimination, and build community for non-religious Kenyans.
        </p>
        <div className="cta-row">
          <button className="btn primary" onClick={() => go("join")}>
            Join AIK
          </button>
          <button className="btn" onClick={() => go("donate")}>
            Donate
          </button>
          <button className="btn" onClick={() => go("events")}>
            Our events
          </button>
        </div>
      </section>
      )}

      {sections.map((s) => (
        <section key={String(s.section_key)} className="cms-section">
          {Boolean(s.heading) && <h2>{String(s.heading)}</h2>}
          <ArticleBody article={{ body: String(s.body ?? ""), title: String(s.heading ?? ""), slug: String(s.section_key ?? ""), category: "", author: "", is_published: true, published_at: null } as never} />
        </section>
      ))}

      <section className="card-grid">
        <article>
          <h2>Our Mission</h2>
          <p>
            To protect civil rights, advance political equality, achieve social inclusion, and
            empower atheists and other non-religious Kenyans through advocacy, education, and
            community building.
          </p>
        </article>
        <article>
          <h2>What is atheism?</h2>
          <p>
            Atheism is simply the absence of belief in deities. Nothing more, nothing less. We
            stand for a Kenya where public policy is made on evidence, not dogma.
          </p>
        </article>
        <article>
          <h2>Community</h2>
          <p>
            Join the Godless Corner (in person, Nairobi) and Atheist Wednesday (online) to meet
            like-minded thinkers. WhatsApp: +254 799 919 666.
          </p>
        </article>
      </section>

      <section>
        <h2>What we do</h2>
        <div className="card-grid">
          <article>
            <h3>Advocacy &amp; policy</h3>
            <p>We engage government and media so public policy is made on evidence — not dogma — protecting freedom of religion, belief, speech and thought for everyone.</p>
          </article>
          <article>
            <h3>Legal &amp; FoRB</h3>
            <p>From our 2016 registration battle to the 2022 petition that tried to deregister us, we defend constitutional rights (Articles 8, 27, 32, 33) in court and in public.</p>
            <p><a href="/resources">Explore the FoRB &amp; legal library →</a></p>
          </article>
          <article>
            <h3>Community &amp; outreach</h3>
            <p>The Godless Corner, Atheist Wednesday, nature walks and our WhatsApp community give non-religious Kenyans a welcoming place to belong — no belief required.</p>
            <p><a href="/events">See upcoming events →</a></p>
          </article>
          <article>
            <h3>Education &amp; media</h3>
            <p>Weekly articles, statements, books, podcasts, masterclasses and recordings that equip freethinkers and curious readers alike.</p>
            <p><a href="/media">Browse the media library →</a></p>
          </article>
        </div>
      </section>

      <section className="impact-strip" aria-label="AIK milestones">
        {[
          ["2016", "Registered", "First non-religious society in Kenya"],
          ["2", "Court victories", "Suspension quashed · deregistration dismissed"],
          ["2017", "Global member", "Associate of Humanists International"],
          ["52 + 26", "Meetups a year", "Weekly online · fortnightly in person"],
        ].map(([big, label, sub]) => (
          <div key={label} className="impact-stat">
            <span className="impact-big">{big}</span>
            <strong>{label}</strong>
            <small>{sub}</small>
          </div>
        ))}
      </section>

      <section className="form-card constitution-strip">
        <h2>“There shall be no State religion.”</h2>
        <p>
          Article 8 of Kenya&apos;s Constitution makes Kenya a secular state, and Article 32 guarantees
          freedom of conscience, religion, thought, belief and opinion to <em>every</em> person — including
          the freedom not to believe. AIK exists to make that promise real: in courtrooms, in policy,
          and in everyday community life.
        </p>
        <p><a href="/about">Read the constitutional foundations →</a> · <a href="/why">Why AIK exists, with sources →</a> · <a href="/resources">Explore the legal library →</a></p>
      </section>

      <section className="form-card">
        <h2>Our story</h2>
        <p>
          AIK was registered on <strong>17 February 2016</strong> — the first atheist organisation in
          Kenya. Two months later the Registrar suspended us; in 2019 the High Court quashed that
          suspension. In 2022 a petition sought our deregistration; the court dismissed it. We are
          an associate member of <strong>Humanists International</strong>, the global humanist
          movement, and we keep showing up: in courtrooms, in the media, and in community — every fortnight.
        </p>
      </section>

      <section>
        <h2>Frequently asked questions</h2>
        <details className="faq"><summary>What is atheism?</summary><p>Simply the absence of belief in deities. Nothing more — atheists hold every other view under the sun, and AIK exists to make sure “none” is never a reason for discrimination.</p></details>
        <details className="faq"><summary>Is my membership or donation private?</summary><p>Yes. We never publish member or donor lists. Communications are opt-in, STK receipts go only to you, and sponsorship cases use pseudonyms unless a person explicitly consents otherwise.</p></details>
        <details className="faq"><summary>How do I join, and what does it cost?</summary><p>Use the multi-step Join page — it confirms the 18+/citizenship eligibility from our Terms, then sends an M-Pesa STK Push for the membership fee. Your membership activates the moment the payment confirms.</p></details>
        <details className="faq"><summary>Where do donations go?</summary><p>To staff-managed funds you can review on the Donate page — coffee for volunteers, the media team, sponsorships, legal defence and the mission. Each fund publishes its raised-vs-spent transparency summary.</p></details>
        <details className="faq"><summary>I’m not an atheist — can I still come to events?</summary><p>Absolutely. The Godless Corner and Atheist Wednesday welcome atheists, agnostics, humanists, skeptics and the simply curious.</p></details>
      </section>

      {nextEvent && (
        <section className="notice">
          <strong>Next event:</strong> {nextEvent.title} —{" "}
          {new Date(nextEvent.starts_at).toLocaleString()} · {nextEvent.venue}{" "}
          <button className="linklike" onClick={() => go("events")}>
            RSVP →
          </button>
        </section>
      )}
    </main>
  );
}
