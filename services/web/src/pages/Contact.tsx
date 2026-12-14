import { useState } from "react";

import { api } from "../api/client";
import { track } from "../tracking/tracker";

export default function Contact() {
  const [type, setType] = useState<"contact" | "volunteer" | "media">("contact");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [interest, setInterest] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    track(type === "volunteer" ? "volunteer_submit" : "contact_submit");
    try {
      const res = await api.enquiry({
        type,
        name,
        email,
        phone,
        subject: interest,
        message:
          type === "volunteer" ? `[${interest}] ${message}` : message,
      });
      setDone(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    }
  }

  return (
    <main className="narrow">
      <h1>Contact &amp; volunteer</h1>
      <p>
        Call/WhatsApp <strong>+254 799 919 666</strong> · hello@atheistsinkenya.org · Summit House, Moi
        Avenue, Nairobi.
      </p>
      <form onSubmit={submit} className="form-card">
        <label>
          I&apos;m here to…
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="contact">Ask a question</option>
            <option value="volunteer">Volunteer</option>
            <option value="media">Media enquiry</option>
          </select>
        </label>
        <label>
          Full name *
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Phone
          <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        {type === "volunteer" && (
          <label>
            Area of interest
            <select value={interest} onChange={(e) => setInterest(e.target.value)}>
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
          Message
          <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>
        {done && <p className="status">{done}</p>}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn primary">
          {type === "volunteer" ? "Apply to volunteer" : "Send"}
        </button>
      </form>
    </main>
  );
}
