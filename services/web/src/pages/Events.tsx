import { useEffect, useState } from "react";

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
