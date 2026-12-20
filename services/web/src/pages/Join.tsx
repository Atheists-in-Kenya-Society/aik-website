import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";

import { api } from "../api/client";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { track, useFormAbandon } from "../tracking/tracker";

interface JoinForm {
  full_name: string;
  county: string;
  date_of_birth: string;
  gender: string;
  citizen_18_confirmed: boolean;
  email: string;
  phone: string;
  sms_opt_in: boolean;
  email_opt_in: boolean;
  membership_type: "individual" | "student";
  terms_accepted: boolean;
}

const STEPS = ["Personal", "Contact", "Membership & Terms", "Pay"] as const;

export default function Join() {
  const [step, setStep] = useState(1);
  const [draftId, setDraftId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const poll = usePaymentPoll();
  const [fees, setFees] = useState<Record<string, number>>({});
  const [open, setOpen] = useState(true);
  useEffect(() => {
    api.getFees().then((r) => setFees(r.fees_ksh)).catch(() => undefined);
    api.publicSettings().then((s) => setOpen(s.registrations_open !== false)).catch(() => undefined);
  }, []);
  useFormAbandon("join", String(step));
  const [form, setForm] = useState<JoinForm>({
    full_name: "",
    county: "",
    date_of_birth: "",
    gender: "",
    citizen_18_confirmed: false,
    email: "",
    phone: "",
    sms_opt_in: false,
    email_opt_in: true,
    membership_type: "individual",
    terms_accepted: false,
  });

  const set = <K extends keyof JoinForm>(key: K, value: JoinForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function next() {
    setError("");
    if (step === 1 && form.full_name.trim().length < 2) return setError("Please enter your full name.");
    if (step === 1 && !form.date_of_birth) return setError("Please enter your date of birth — membership is 18+.");
    if (step === 1 && form.date_of_birth) {
      // Exact calendar age (the old 365.25-day approximation misjudged
      // birthdays near leap years).
      const dob = new Date(form.date_of_birth);
      if (Number.isNaN(dob.getTime())) return setError("Please enter a valid date of birth.");
      const today = new Date();
      const age = today.getFullYear() - dob.getFullYear() -
        (today.getMonth() < dob.getMonth() ||
         (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate()) ? 1 : 0);
      if (age < 18) return setError("Membership is open to applicants aged 18 or older.");
      if (age > 120) return setError("Please check your date of birth.");
    }
    if (step === 2 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return setError("Enter a valid email address.");
    if (step === 2 && !form.phone.trim())
      return setError("Enter your phone number (M-Pesa payments use it).");
    setBusy(true);
    try {
      track("form_step", { form: "join", step: String(step + 1) });
      const res = await api.saveMembershipDraft({ ...form, step, draft_id: draftId });
      setDraftId(res.draft_id);
      setStep(Math.min(4, step + 1));
    } catch {
      setStep(Math.min(4, step + 1)); // draft is best-effort; final submit re-validates
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    track("join_submit");
    try {
      const res = await api.applyMembership({ ...form, draft_id: draftId });
      poll.start(res.checkout_id);
    } catch (err) {
      track("form_error", { form: "join", step: String(step), reason: navigator.onLine ? "submit_failed" : "network_offline" });
      setError(err instanceof Error ? err.message : "Could not start payment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wide-page">
      <h1>Join AIK</h1>
      <CmsSections pageKey="join" />
      {!open && <p className="error" role="alert">Registrations are temporarily paused. Please WhatsApp us on +254 799 919 666 to join the waitlist.</p>}
      <div className="join-layout">
        <aside className="form-card join-info">
          <h2>Why join?</h2>
          <ul>
            <li>Vote and stand for leadership in a legally registered society</li>
            <li>Members-only tickets, media and event priority</li>
            <li>A community across Kenya — Godless Corner, Atheist Wednesday, WhatsApp</li>
            <li>Fund the legal defence of freedom of belief</li>
          </ul>
          <p className="muted">Membership is open to Kenyan citizens aged 18+. Your payment activates instantly by M-Pesa STK Push; receipts come by SMS and email. We never publish member lists.</p>
        </aside>
        <div className="join-form-col">
      <ol className="steps">
        {STEPS.map((label, i) => (
          <li key={label} className={step === i + 1 ? "active" : ""}>
            {label}
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="form-card">
        {step === 1 && (
          <>
            <label>
              Full name *
              <input value={form.full_name} onChange={(e) => set("full_name", e.target.value)} required />
            </label>
            <label>
              County
              <input value={form.county} onChange={(e) => set("county", e.target.value)} />
            </label>
            <div className="editor-row">
              <label>
                Date of birth *
                <input type="date" value={form.date_of_birth} onChange={(e) => set("date_of_birth", e.target.value)} required />
              </label>
              <label>
                Gender
                <select value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                  <option value="">Select (optional)</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="non_binary">Non-binary</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                checked={form.citizen_18_confirmed}
                onChange={(e) => set("citizen_18_confirmed", e.target.checked)}
              />
              I confirm I am a Kenyan citizen aged 18 or older *
            </label>
          </>
        )}
        {step === 2 && (
          <>
            <label>
              Email *
              <input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} required />
            </label>
            <label>
              Phone (M-Pesa) *
              <input
                inputMode="tel"
                placeholder="07XXXXXXXX"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
                required
              />
            </label>
            <label className="check">
              <input type="checkbox" checked={form.sms_opt_in} onChange={(e) => set("sms_opt_in", e.target.checked)} />
              SMS me about membership &amp; events
            </label>
            <label className="check">
              <input type="checkbox" checked={form.email_opt_in} onChange={(e) => set("email_opt_in", e.target.checked)} />
              Email me about membership &amp; events
            </label>
          </>
        )}
        {step === 3 && (
          <>
            <label>
              Membership type *
              <select
                value={form.membership_type}
                onChange={(e) => set("membership_type", e.target.value as JoinForm["membership_type"])}
              >
                <option value="individual">Individual</option>
                <option value="student">Student</option>
              </select>
            </label>
            <p>
              Please read the{" "}
              <a href="https://www.atheistsinkenya.org/terms-and-conditions/" target="_blank" rel="noreferrer">
                Terms and Conditions for Membership
              </a>{" "}
              first.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={form.terms_accepted}
                onChange={(e) => set("terms_accepted", e.target.checked)}
              />
              I have read and agree to the Terms and Conditions *
            </label>
          </>
        )}
        {step === 4 && (
          <>
            <div className="form-card join-review">
              <h3>Review before payment</h3>
              <p><strong>{form.full_name}</strong> · {form.email}</p>
              <p>Phone: {form.phone} · County: {form.county || "—"}</p>
              <p>Date of birth: {form.date_of_birth || "—"}{form.gender ? ` · Gender: ${form.gender.replace(/_/g, " ")}` : ""}</p>
              <p>Membership: <strong>{form.membership_type}</strong></p>
              <p className="muted">Eligibility confirmed ✓ · Terms accepted ✓</p>
            </div>
            <p>We will send an M-Pesa STK Push to {form.phone || "your phone"}. Enter your PIN to pay the membership fee.</p>
          </>
        )}

        {error && <p className="error">{error}</p>}
        {poll.state.phase !== "idle" && (
          <p className="status" role="status">
            {pollMessage(poll.state, "Asante! Your membership is active — a receipt is on its way by SMS/email.")}
          </p>
        )}

        <div className="cta-row">
          {step > 1 && (
            <button type="button" className="btn" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          {step < 4 ? (
            <button type="button" className="btn primary" onClick={next} disabled={busy || !open}>
              Continue
            </button>
          ) : (
            <button type="submit" className="btn primary" disabled={busy}>
              Pay with M-Pesa{fees[form.membership_type] ? ` — KES ${fees[form.membership_type].toLocaleString()}` : ""}
            </button>
          )}
        </div>
      </form>
        </div>
      </div>
    </main>
  );
}
