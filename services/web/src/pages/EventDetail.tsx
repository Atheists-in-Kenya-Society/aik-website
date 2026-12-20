import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { ApiEvent } from "../api/types";
import { googleCalendarUrl, RsvpModal } from "./Events";

export default function EventDetail() {
  const slug = window.location.pathname.replace(/^\/events\//, "").replace(/\/$/, "");
  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [error, setError] = useState("");
  const [showRsvp, setShowRsvp] = useState(false);
  const [idx, setIdx] = useState(0);

  const load = () => {
    api.getEvent(slug).then(setEvent).catch(() => setError("This event could not be found."));
  };
  useEffect(load, [slug]);

  if (error) return <main className="narrow"><p className="error">{error}</p><p><a href="/events">← All events</a></p></main>;
  if (!event) return <main className="narrow"><p className="muted">Loading event…</p></main>;

  const media = event.media_items ?? [];
  const cur = media[Math.min(idx, Math.max(0, media.length - 1))];
  const src = cur?.file_url || cur?.external_url;
  // A YouTube/link item is not a video file — embed it instead of <video src>.
  const yt = src?.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  const full = (event.spots_left !== null && event.spots_left !== undefined && event.spots_left === 0);

  return (
    <main>
      <p><a href="/events">← All events</a></p>
      <h1>{event.title}</h1>
      <p>
        <strong>{new Date(event.next_occurrence_at ?? event.starts_at).toLocaleString()}</strong>
        {event.format === "online" ? " · Online event — joining link sent with your ticket after RSVP" : event.venue ? ` · ${event.venue}` : ""}
      </p>
      <p className="muted">
        <span className={event.format === "online" ? "chip chip-kind" : "chip"}>{event.format === "online" ? "Online" : "In person"}</span>{" "}
        {event.recurrence && event.recurrence !== "none"
          ? `${event.recurrence === "weekly" ? "Weekly meeting" : "Fortnightly meeting"}${event.current_tracking_id ? ` · edition ${event.current_tracking_id}` : ""}`
          : "One-off event"}
      </p>
      <p>{event.description}</p>

      {media.length > 0 && (
        <div className="event-carousel">
          {yt && src ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${yt[1]}`}
              title={cur.title || event.title}
              style={{ width: "100%", aspectRatio: "16/9", border: 0, borderRadius: 12 }}
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : cur.kind === "video" && src ? (
            <video src={src} controls style={{ width: "100%", borderRadius: 12 }} />
          ) : src ? (
            <img src={src} alt={cur.title} loading="lazy" decoding="async" style={{ width: "100%", borderRadius: 12, aspectRatio: "16/9", objectFit: "cover" }} />
          ) : null}
          {media.length > 1 && (
            <div className="cta-row" style={{ justifyContent: "center" }}>
              <button type="button" className="btn small" onClick={() => setIdx((idx - 1 + media.length) % media.length)}>←</button>
              <span className="muted">{idx + 1} / {media.length}</span>
              <button type="button" className="btn small" onClick={() => setIdx((idx + 1) % media.length)}>→</button>
            </div>
          )}
        </div>
      )}

      <p className="muted">
        {event.price_ksh ? `KES ${event.price_ksh.toLocaleString()} per person` : "Free entry"} ·{" "}
        {event.confirmed_count ?? event.attendees_count} confirmed
        {event.spots_left !== null && event.spots_left !== undefined
          ? full ? " · FULL — RSVP joins the waitlist" : ` · ${event.spots_left} spot(s) left`
          : ""}
      </p>
      {event.capacity > 0 && (
        <div className="spots-bar" aria-label={`${event.confirmed_count ?? 0} of ${event.capacity} spots filled`}>
          <span style={{ width: `${Math.min(100, (100 * (event.confirmed_count ?? 0)) / event.capacity)}%` }} />
        </div>
      )}
      <div className="cta-row">
        <button type="button" className="btn primary" onClick={() => setShowRsvp(true)}>
          {full ? "Join the waitlist" : `RSVP${event.price_ksh ? ` — KES ${event.price_ksh.toLocaleString()}` : ""}`}
        </button>
        <a className="btn" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">Add to Google Calendar</a>
        <a className="btn small" href={`/api/events/events/${event.id}/calendar/`}>Download .ics</a>
      </div>

      {showRsvp && (
        <RsvpModal event={event} onClose={() => setShowRsvp(false)} onConfirmed={load} />
      )}
    </main>
  );
}
