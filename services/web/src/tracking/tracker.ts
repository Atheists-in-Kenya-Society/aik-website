import { useEffect } from "react";

/** First-party, consent-gated visitor tracking.
 *  - Nothing is sent until the visitor chooses "Accept analytics".
 *  - Anonymous visitor/session IDs only; the server hashes IPs daily.
 *  - Bots are dropped server-side; malformed batches are ignored. */
const CONSENT_KEY = "aik_tracking_consent";
const VISITOR_KEY = "aik_vid";
const SESSION_KEY = "aik_sid";

export type Consent = "granted" | "essential";

export function getConsent(): Consent | null {
  const v = localStorage.getItem(CONSENT_KEY);
  return v === "granted" || v === "essential" ? v : null;
}
export function setConsent(c: Consent): void {
  localStorage.setItem(CONSENT_KEY, c);
  if (c === "granted") flush();
}

function uuid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function getDeviceId(): string {
  return visitorId();
}

function visitorId(): string {
  let v = localStorage.getItem(VISITOR_KEY);
  if (!v) { v = uuid(); localStorage.setItem(VISITOR_KEY, v); }
  return v;
}
function sessionId(): string {
  const now = Date.now();
  const last = Number(localStorage.getItem("aik_last_activity") || 0);
  let s = sessionStorage.getItem(SESSION_KEY);
  if (!s || now - last > 30 * 60 * 1000) {
    s = uuid();
    sessionStorage.setItem(SESSION_KEY, s);
  }
  localStorage.setItem("aik_last_activity", String(now));
  return s;
}
function utm(name: string): string {
  return new URLSearchParams(window.location.search).get(name) ?? "";
}

interface TrackEvent {
  visitor_id: string;
  device_id: string;
  session_id: string;
  event_type: string;
  path: string;
  referrer: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  consent: boolean;
  metadata: Record<string, unknown>;
}

const queue: TrackEvent[] = [];
let timer: number | undefined;

export function track(eventType: string, metadata: Record<string, unknown> = {}): void {
  if (getConsent() !== "granted") return;
  queue.push({
    visitor_id: visitorId(),
    device_id: visitorId(),
    session_id: sessionId(),
    event_type: eventType,
    path: window.location.pathname,
    referrer: document.referrer || "",
    utm_source: utm("utm_source"),
    utm_medium: utm("utm_medium"),
    utm_campaign: utm("utm_campaign"),
    consent: true,
    metadata,
  });
  if (queue.length >= 10) void flush();
  else {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void flush(), 4000);
  }
}

export function trackPageView(): void {
  track("page_view");
}

async function flush(): Promise<void> {
  if (!queue.length || getConsent() !== "granted") return;
  const events = queue.splice(0, queue.length);
  try {
    await fetch("/api/tracking/events/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
      keepalive: true,
    });
  } catch {
    queue.unshift(...events); // retry next flush; never break the page
  }
}


/**
 * Records why a form was abandoned: tab close, going offline, or
 * 3 minutes idle — plus the step reached. Field *values* are never sent.
 * Usage: useFormAbandon("join", String(step))
 */
export function useFormAbandon(formId: string, step: string): void {
  useEffect(() => {
    let fired = false;
    const fire = (reason: string) => {
      if (fired) return;
      fired = true;
      track("form_abandon", { form: formId, step, reason });
      void flush();
    };
    const onBeforeUnload = () => fire(navigator.onLine ? "closed_tab" : "network_offline");
    let idle = window.setTimeout(() => fire("idle_timeout"), 180_000);
    const reset = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(() => fire("idle_timeout"), 180_000);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      window.clearTimeout(idle);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [formId, step]);
}
