import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { Fund, SponsorshipCase } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { track } from "../tracking/tracker";

const COFFEE_PRESETS = [150, 300, 500, 1000];
const DEFAULT_PRESETS = [100, 250, 500, 1000, 2500, 5000];

export default function Donate() {
  const [tab, setTab] = useState<"give" | "pledge">("give");
  const [funds, setFunds] = useState<Fund[]>([]);
  const [cases, setCases] = useState<SponsorshipCase[]>([]);
  const [fundSlug, setFundSlug] = useState("");
  const [caseId, setCaseId] = useState<number | null>(null);
  const [amount, setAmount] = useState("500");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const poll = usePaymentPoll();

  // Pledge form
  const [pledgeKind, setPledgeKind] = useState("books");
  const [pledgeDesc, setPledgeDesc] = useState("");
  const [pledgeQty, setPledgeQty] = useState("");
  const [pledgeDone, setPledgeDone] = useState("");

  useEffect(() => {
    api
      .listFunds()
      .then((r) => {
        setFunds(r.results);
        const preferred = r.results.find((f) => f.slug === "support-the-mission") ?? r.results[0];
        if (preferred) setFundSlug(preferred.slug);
      })
      .catch(() => setError("Funds are loading — you can still give via Paybill below."));
  }, []);

  const fund = funds.find((f) => f.slug === fundSlug);
  useEffect(() => {
    if (!fund) { setCases([]); return; }
    api.listCases(fund.id).then((r) => setCases(r.results.filter((c) => c.status === "active"))).catch(() => setCases([]));
  }, [fund]);

  const presets = fundSlug === "buy-the-team-coffee" ? COFFEE_PRESETS : DEFAULT_PRESETS;

  async function submitDonation(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    track("donate_submit", { fund: fundSlug });
    try {
      const res = await api.donate({
        amount_ksh: Number(amount),
        phone, name, email, anonymous,
        fund_slug: fundSlug || undefined,
        sponsorship_case_id: caseId ?? undefined,
      });
      poll.start(res.checkout_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start donation.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPledge(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setPledgeDone("");
    track("pledge_submit", { kind: pledgeKind });
    try {
      await api.createPledge({
        fund: fund?.id ?? undefined,
        kind: pledgeKind,
        description: pledgeDesc,
        quantity: pledgeQty ? Number(pledgeQty) : undefined,
        donor_name: name,
        phone,
        email,
      });
      setPledgeDone("Asante! Your pledge is recorded — we'll contact you to arrange it.");
      setPledgeDesc("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record pledge.");
    }
  }

  return (
    <main className="narrow">
      <h1>Donate</h1>
      <p>Choose where your support goes. Every fund shows its real progress, calculated from confirmed donations.</p>

      <div className="cta-row">
        <button className={tab === "give" ? "btn primary" : "btn"} onClick={() => setTab("give")}>Give money</button>
        <button className={tab === "pledge" ? "btn primary" : "btn"} onClick={() => setTab("pledge")}>Pledge books, items or time</button>
      </div>

      {tab === "give" ? (
        <>
          <div className="card-grid">
            {funds.map((f) => (
              <article key={f.slug} style={f.slug === fundSlug ? { outline: "3px solid var(--brand-orange)" } : undefined}>
                <h2>{f.title}</h2>
                <p>{f.description}</p>
                <p>
                  <strong>KES {f.raised_ksh.toLocaleString()} raised</strong>
                  {f.goal_ksh ? ` of ${f.goal_ksh.toLocaleString()}` : ""}
                  {f.progress_pct !== null ? ` (${f.progress_pct}%)` : ""}
                </p>
                {f.goal_ksh !== null && (
                  <div className="progress" aria-label={`${f.title} progress`}>
                    <div style={{ width: `${Math.min(100, f.progress_pct ?? 0)}%` }} />
                  </div>
                )}
                <button className="btn" onClick={() => { setFundSlug(f.slug); setCaseId(null); }}>
                  {f.slug === fundSlug ? "Selected ✓" : "Give to this fund"}
                </button>
              </article>
            ))}
          </div>

          <form onSubmit={submitDonation} className="form-card">
            <h2>{fund ? `Donate to: ${fund.title}` : "Donate"}</h2>
            {cases.length > 0 && (
              <label>
                Sponsor a specific case (optional)
                <select value={caseId ?? ""} onChange={(e) => setCaseId(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">General fund</option>
                  {cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} {c.target_ksh ? `— KES ${c.target_ksh.toLocaleString()} target` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Amount (KES) *
              <input type="number" min={1} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </label>
            <div className="presets">
              {presets.map((v) => (
                <button type="button" key={v} onClick={() => setAmount(String(v))}>{v}</button>
              ))}
            </div>
            <label>
              Phone (M-Pesa) *
              <input inputMode="tel" placeholder="07XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </label>
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} disabled={anonymous} />
            </label>
            <label>
              Email (for receipt)
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="check">
              <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
              Donate anonymously
            </label>
            {error && <p className="error">{error}</p>}
            {poll.state.phase !== "idle" && (
              <p className="status" role="status">{pollMessage(poll.state, "Asante sana for supporting AIK!")}</p>
            )}
            <button type="submit" className="btn primary" disabled={busy}>Donate with M-Pesa</button>
          </form>
        </>
      ) : (
        <form onSubmit={submitPledge} className="form-card">
          <h2>Pledge a gift in kind</h2>
          <p>Books for our library corners, equipment, professional time — tell us what you&apos;d like to give and we&apos;ll arrange collection/delivery.</p>
          <label>
            For fund
            <select value={fundSlug} onChange={(e) => setFundSlug(e.target.value)}>
              <option value="">Where most needed</option>
              {funds.map((f) => <option key={f.slug} value={f.slug}>{f.title}</option>)}
            </select>
          </label>
          <label>
            Type of pledge
            <select value={pledgeKind} onChange={(e) => setPledgeKind(e.target.value)}>
              <option value="books">Books</option>
              <option value="items">Items / equipment</option>
              <option value="time">Time (volunteering)</option>
              <option value="skills">Skills / professional help</option>
              <option value="money">Money later</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            What are you pledging? *
            <textarea rows={3} value={pledgeDesc} onChange={(e) => setPledgeDesc(e.target.value)} required
              placeholder="e.g. 12 science books for secondary students" />
          </label>
          <label>
            Quantity (if applicable)
            <input type="number" min={1} value={pledgeQty} onChange={(e) => setPledgeQty(e.target.value)} />
          </label>
          <label>
            Your name *
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            Phone *
            <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {pledgeDone && <p className="status">{pledgeDone}</p>}
          {error && <p className="error">{error}</p>}
          <button type="submit" className="btn primary" disabled={busy}>Record my pledge</button>
        </form>
      )}

      <section className="form-card">
        <h2>Other ways to give</h2>
        <ul>
          <li><strong>Lipa na M-Pesa Paybill:</strong> 522533 · Account 8009666 · Atheists In Kenya Society</li>
          <li><strong>KCB:</strong> Atheists In Kenya Society · 1272744043 · SWIFT KCBLKENX</li>
          <li>PayPal (diaspora): via the link on the legacy site.</li>
        </ul>
      </section>
    </main>
  );
}
