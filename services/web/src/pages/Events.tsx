import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";

import { api } from "../api/client";
import type { ApiEvent } from "../api/types";

export default function Events() {
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .listEvents()
      .then((r) => setEvents(r.results))
      .catch(() => setError("Could not load events right now — please WhatsApp +254 799 919 666."));
  }, []);

  return (
    <main>
      <h1>Events</h1>
      <CmsSections pageKey="events" />
      <p>
        <strong>The Godless Corner</strong> — every second Sunday, Swiss-Belinn Hotel Kileleshwa (free entry).{" "}
        <strong>Atheist Wednesday</strong> — weekly online meetup, Wednesdays 10pm EAT on Zoom.
      </p>
      <p>RSVP below: you&apos;ll get a confirmation with a ticket code by SMS/email, plus reminders before the event.</p>
      {error && <p className="error">{error}</p>}
      <div className="card-grid">
        {events.map((ev) => (
          <article key={ev.id}>
            <h2>{ev.title}</h2>
            <p>
              <strong>{new Date(ev.starts_at).toLocaleString()}</strong>
              {ev.venue ? ` · ${ev.venue}` : ""}
            </p>
            {ev.recurrence && ev.recurrence !== "none" && (
              <p className="muted">
                {ev.recurrence === "weekly" ? "Weekly meeting" : "Fortnightly meeting"} · next edition{" "}
                {new Date(ev.next_occurrence_at ?? ev.starts_at).toLocaleString()}
                {ev.current_tracking_id ? ` · edition ${ev.current_tracking_id}` : ""}
              </p>
            )}
            <p>{ev.description}</p>
            <EventCarousel items={ev.media_items ?? []} />
            <p className="muted">
              {ev.confirmed_count ?? ev.attendees_count} confirmed
              {ev.capacity > 0 ? ` · ${Math.max(0, ev.capacity - (ev.confirmed_count ?? 0))} spots left` : ""}
              {ev.waitlisted_count ? ` · ${ev.waitlisted_count} waitlisted` : ""}
              {ev.spots_left !== null && ev.spots_left !== undefined
                ? ev.spots_left === 0
                  ? " · FULL — join the waitlist via the RSVP form"
                  : ` · ${ev.spots_left} spot(s) left`
                : ""}
            </p>
            <div className="cta-row">
              {ev.google_form_url && (
                <a className="btn primary" href={ev.google_form_url} target="_blank" rel="noreferrer">
                  RSVP — confirm attendance
                </a>
              )}
              <a className="btn" href={`/api/events/events/${ev.id}/calendar/`}>
                Add to calendar
              </a>
            </div>
          </article>
        ))}
      </div>
      {events.length === 0 && !error && <p>No upcoming events scheduled yet.</p>}

      <CancelRsvp />
    </main>
  );
}


function CancelRsvp() {
  const [ticket, setTicket] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(""); setErr("");
    try {
      const res = await api.cancelAttendees({ ticket_code: ticket, phone });
      setMsg(`RSVP cancelled (status: ${res.status}). If the event was full, the first waitlisted person has been promoted.`);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not cancel — check ticket code and phone.");
    }
  }

  return (
    <form onSubmit={submit} className="form-card">
      <h2>Cancel an RSVP</h2>
      <label>
        Ticket code (from your confirmation SMS/email)
        <input value={ticket} onChange={(e) => setTicket(e.target.value)} required placeholder="AIK-XXXX-XXXX" />
      </label>
      <label>
        Phone used to RSVP
        <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      </label>
      {msg && <p className="status">{msg}</p>}
      {err && <p className="error">{err}</p>}
      <button type="submit" className="btn">Cancel RSVP</button>
    </form>
  );
}


function EventCarousel({ items }: { items: { id: number; kind: string; title: string; file_url: string | null; external_url: string }[] }) {
  const [idx, setIdx] = useState(0);
  if (!items?.length) return null;
  const cur = items[Math.min(idx, items.length - 1)];
  const src = cur.file_url || cur.external_url;
  return (
    <div className="event-carousel">
      {cur.kind === "video" && src ? (
        <video src={src} controls style={{ width: "100%", borderRadius: 10 }} />
      ) : src ? (
        <a href={src} target="_blank" rel="noreferrer">
          <img src={src} alt={cur.title} style={{ width: "100%", borderRadius: 10, aspectRatio: "16/9", objectFit: "cover" }} />
        </a>
      ) : null}
      {items.length > 1 && (
        <div className="cta-row" style={{ justifyContent: "center" }}>
          <button type="button" className="btn small" onClick={() => setIdx((idx - 1 + items.length) % items.length)}>←</button>
          <span className="muted">{idx + 1} / {items.length}</span>
          <button type="button" className="btn small" onClick={() => setIdx((idx + 1) % items.length)}>→</button>
        </div>
      )}
    </div>
  );
}
