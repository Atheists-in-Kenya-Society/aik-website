import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { ApiEvent } from "../api/types";
import type { Page } from "../App";

export default function Home({ go }: { go: (p: Page) => void }) {
  const [nextEvent, setNextEvent] = useState<ApiEvent | null>(null);

  useEffect(() => {
    api
      .listEvents()
      .then((r) => setNextEvent(r.results[0] ?? null))
      .catch(() => setNextEvent(null));
  }, []);

  return (
    <main>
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
