import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";
import Wizard from "../components/Wizard";
import { api } from "../api/client";
import type { ApiEvent } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { track } from "../tracking/tracker";

export function googleCalendarUrl(ev: ApiEvent): string {
  const start = new Date(ev.next_occurrence_at ?? ev.starts_at);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: (ev.description || "Atheists In Kenya Society event").slice(0, 500),
    location: ev.format === "online" ? `online ${ev.venue || ""}` : ev.venue || "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

interface RsvpResult {
  status: string;
  ticket_code: string;
  google_calendar_url: string;
  amount_ksh: number;
}

export function RsvpModal({ event, onClose, onConfirmed }: { event: ApiEvent; onClose: () => void; onConfirmed: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "", email: "", guests: 0, notes: "" });
  const [phase, setPhase] = useState<"form" | "paying" | "done">("form");
  const [result, setResult] = useState<RsvpResult | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // Accessibility basics for the dialog: Escape closes, background cannot
    // scroll, and keyboard focus starts inside (and returns on close).
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const first = document.querySelector<HTMLElement>(".modal-panel input, .modal-panel button");
    first?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const poll = usePaymentPoll();
  const paid = Boolean(event.price_ksh);
  const guestsNum = Math.max(0, Number(form.guests) || 0);
  const total = paid ? (event.price_ksh ?? 0) * (1 + guestsNum) : 0;

  useEffect(() => {
    if (poll.state.phase === "paid" && result) {
      setPhase("done");
      onConfirmed();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll.state.phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit() {
    setError("");
    const res = await api.rsvpEvent(event.id, { ...form, guests: Number(form.guests) });
    setResult(res);
    if (res.checkout_id) {
      setPhase("paying");
      poll.start(res.checkout_id);
    } else {
      setPhase("done");
      onConfirmed();
    }
    track("form_complete", { form: "rsvp", slug: event.slug });
  }

  const f = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={`RSVP for ${event.title}`} onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close RSVP">×</button>
        {phase === "done" && result ? (
          <div className="rsvp-done">
            <h2>You're in! 🎟</h2>
            <p className="muted">{event.title} · {new Date(event.starts_at).toLocaleString()}</p>
            <p>Your ticket code:</p>
            <p className="ticket-code">{result.ticket_code}</p>
            <p className="muted">Status: {result.status} — a copy is on its way by SMS/email.</p>
            {event.format === "online" && event.online_url && (
              <p>
                <a className="btn primary" href={event.online_url} target="_blank" rel="noreferrer">
                  Join online event ↗
                </a>
              </p>
            )}
            <div className="cta-row">
              <a className="btn primary" href={result.google_calendar_url} target="_blank" rel="noreferrer">
                Add to Google Calendar
              </a>
              <a className="btn" href={`/api/events/events/${event.id}/calendar/`}>Download .ics</a>
              <button type="button" className="btn" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : phase === "paying" ? (
          <div className="rsvp-paying">
            <h2>Confirm your seat</h2>
            <p>Enter your M-Pesa PIN to pay <strong>KES {total.toLocaleString()}</strong> for <strong>{event.title}</strong>.</p>
            <p className="status" role="status">{pollMessage(poll.state, "Payment confirmed — your ticket is below!")}</p>
            {poll.state.phase === "failed" && (
              <button type="button" className="btn primary" onClick={() => void submit()}>Resend STK Push</button>
            )}
            <button type="button" className="btn" onClick={onClose}>Close</button>
          </div>
        ) : (
          <Wizard
            title={`RSVP — ${event.title}`}
            confirmLabel={paid ? `Continue to payment (KES ${total.toLocaleString()})` : "Confirm RSVP"}
            onCancel={onClose}
            onConfirm={submit}
            steps={[
              {
                key: "details", title: "Your details",
                validate: () => (!form.name.trim() ? "Enter your name." : !form.phone.trim() && !form.email.trim() ? "Add a phone or email for your ticket." : null),
                render: () => (<>
                  <p className="muted">
                    {new Date(event.next_occurrence_at ?? event.starts_at).toLocaleString()} · {event.format === "online" ? "Online event" : event.venue}
                    {paid ? ` · KES ${(event.price_ksh ?? 0).toLocaleString()} per person` : " · Free entry"}
                  </p>
                  <label>Full name *<input value={form.name} onChange={f("name")} autoComplete="name" /></label>
                  <label>Phone (for ticket SMS)<input inputMode="tel" value={form.phone} onChange={f("phone")} placeholder="07…" /></label>
                  <label>Email (for ticket email)<input type="email" value={form.email} onChange={f("email")} placeholder="you@example.com" /></label>
                  <label>Additional guests<input type="number" min={0} max={10} value={form.guests} onChange={(e) => setForm({ ...form, guests: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} /></label>
                  <label>Dietary / access needs<textarea rows={2} value={form.notes} onChange={f("notes")} placeholder="Anything we should know? (optional)" /></label>
                </>),
              },
            ]}
            review={() => (
              <div className="form-card">
                <p><strong>{form.name}</strong> · {form.phone || form.email}</p>
                <p>{event.title} · {new Date(event.next_occurrence_at ?? event.starts_at).toLocaleString()}</p>
                <p className="muted">Guests: +{guestsNum}{form.notes ? ` · ${form.notes}` : ""}</p>
                {paid && <p className="muted">KES {(event.price_ksh ?? 0).toLocaleString()} × {1 + guestsNum} person(s) = <strong>KES {total.toLocaleString()}</strong></p>}
                {paid && <p><strong>Total to pay: KES {total.toLocaleString()}</strong> — an M-Pesa STK Push follows on the next step.</p>}
              </div>
            )}
          />
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}

export default function Events() {
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [error, setError] = useState("");
  const [rsvpFor, setRsvpFor] = useState<ApiEvent | null>(null);

  const load = () => {
    api
      .listEvents()
      .then((r) => setEvents(r.results))
      .catch(() => setError("Could not load events right now — please WhatsApp +254 799 919 666."));
  };
  useEffect(load, []);

  return (
    <main>
      <h1>Events</h1>
      <CmsSections pageKey="events" />
      <p>
        <strong>The Godless Corner</strong> — every second Sunday, Swiss-Belinn Hotel Kileleshwa (free entry).{" "}
        <strong>Atheist Wednesday</strong> — weekly online meetup, Wednesdays 10pm EAT on Zoom.
      </p>
      <p>RSVP in a few taps below: you&apos;ll get a confirmation with a ticket code by SMS/email, plus reminders before the event.</p>
      {error && <p className="error">{error}</p>}
      <div className="card-grid">
        {events.map((ev) => (
          <article key={ev.id} className="event-card">
            <div className="event-date-badge" aria-hidden="true">
              <strong>{new Date(ev.next_occurrence_at ?? ev.starts_at).getDate()}</strong>
              <span>{new Date(ev.next_occurrence_at ?? ev.starts_at).toLocaleString([], { month: "short" }).toUpperCase()}</span>
            </div>
            <h2><a href={`/events/${ev.slug}`}>{ev.title}</a></h2>
            <p><span className={ev.format === "online" ? "chip chip-kind" : "chip"}>{ev.format === "online" ? "Online" : "Physical"}</span></p>
            <p>
              <strong>{new Date(ev.starts_at).toLocaleString()}</strong>
              {ev.format === "online" ? " · Online event" : ev.venue ? ` · ${ev.venue}` : ""}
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
              {ev.price_ksh ? `KES ${ev.price_ksh.toLocaleString()} per person` : "Free entry"}
              {` · ${ev.confirmed_count ?? ev.attendees_count} confirmed`}
              {ev.spots_left !== null && ev.spots_left !== undefined
                ? ev.spots_left === 0
                  ? " · FULL — RSVP joins the waitlist"
                  : ` · ${ev.spots_left} spot(s) left`
                : ""}
            </p>
            {ev.capacity > 0 && (
              <div className="spots-bar" aria-label={`${ev.confirmed_count ?? 0} of ${ev.capacity} spots filled`}>
                <span style={{ width: `${Math.min(100, (100 * (ev.confirmed_count ?? 0)) / ev.capacity)}%` }} />
              </div>
            )}
            <div className="cta-row">
              <button type="button" className="btn primary" onClick={() => setRsvpFor(ev)}>
                RSVP{ev.price_ksh ? ` — KES ${ev.price_ksh.toLocaleString()}` : ""}
              </button>
              <a className="btn" href={googleCalendarUrl(ev)} target="_blank" rel="noreferrer">
                Add to Google Calendar
              </a>
            </div>
          </article>
        ))}
      </div>
      {events.length === 0 && !error && <p>No upcoming events scheduled yet.</p>}

      {rsvpFor && (
        <RsvpModal event={rsvpFor} onClose={() => setRsvpFor(null)} onConfirmed={load} />
      )}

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
