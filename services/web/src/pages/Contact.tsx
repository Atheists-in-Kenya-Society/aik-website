import { useState } from "react";

import CmsSections from "../components/CmsSections";

import { api } from "../api/client";
import { track, useFormAbandon } from "../tracking/tracker";

export default function Contact() {
  useFormAbandon("contact", "form");
  const [type, setType] = useState<"contact" | "volunteer" | "media">("contact");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [interest, setInterest] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function edit<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      // A stale confirmation/error must not sit next to edited fields.
      setDone("");
      setError("");
    };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setDone("");
    if (!email.trim() && !phone.trim()) {
      setError("Add an email or phone number so we can reply to you.");
      return;
    }
    if (!message.trim()) {
      setError("Please write a short message.");
      return;
    }
    setBusy(true);
    track(type === "volunteer" ? "volunteer_submit" : "contact_submit");
    try {
      const res = await api.enquiry({
        type,
        name,
        email,
        phone,
        subject: interest,
        message:
          type === "volunteer" ? `[${interest || "Volunteer"}] ${message}` : message,
      });
      setDone(res.message);
      // Clear the form so a second submission is a fresh enquiry.
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
      setInterest("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wide-page">
      <h1>Contact &amp; volunteer</h1>
      <CmsSections pageKey="contact" />
      <p>
        Call/WhatsApp <strong>+254 799 919 666</strong> · hello@atheistsinkenya.org · Summit House, Moi
        Avenue, Nairobi.
      </p>
      <div className="contact-layout">
        <aside className="form-card">
          <h2>Reach us directly</h2>
          <p><strong>Call / WhatsApp:</strong> +254 799 919 666</p>
          <p><strong>Email:</strong> hello@atheistsinkenya.org</p>
          <p><strong>Office:</strong> Summit House, Moi Avenue, Nairobi</p>
          <p className="muted">Media enquiries, membership questions, legal-help referrals and volunteering all start here — we route your message to the right team.</p>
          <p><a className="btn" href="/events">This month&apos;s events →</a></p>
          <p className="muted">Already a member? Track your messages in the <a href="/portal">member portal</a> under “My Queries”.</p>
        </aside>
      <form onSubmit={submit} className="form-card" noValidate>
        <label>
          I&apos;m here to…
          <select value={type} onChange={(e) => edit(setType)(e.target.value as typeof type)}>
            <option value="contact">Ask a question</option>
            <option value="volunteer">Volunteer</option>
            <option value="media">Media enquiry</option>
          </select>
        </label>
        <label>
          Full name *
          <input value={name} onChange={(e) => edit(setName)(e.target.value)} required />
        </label>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => edit(setEmail)(e.target.value)} placeholder="you@example.com" />
        </label>
        <label>
          Phone
          <input inputMode="tel" value={phone} onChange={(e) => edit(setPhone)(e.target.value)} placeholder="07…" />
        </label>
        <p className="muted">Give us at least one of email or phone — that&apos;s how we reply.</p>
        {type === "volunteer" && (
          <label>
            Area of interest
            <select value={interest} onChange={(e) => edit(setInterest)(e.target.value)}>
              <option value="">Select…</option>
              <option>Communications</option>
              <option>IT / Digital</option>
              <option>Legal</option>
              <option>Events</option>
              <option>Marketing / PR</option>
              <option>Admin</option>
            </select>
          </label>
        )}
        <label>
          Message *
          <textarea rows={4} value={message} onChange={(e) => edit(setMessage)(e.target.value)} required />
        </label>
        <p className="status" role="status" aria-live="polite">{done}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Sending…" : type === "volunteer" ? "Apply to volunteer" : "Send"}
        </button>
      </form>
      </div>
    </main>
  );
}
