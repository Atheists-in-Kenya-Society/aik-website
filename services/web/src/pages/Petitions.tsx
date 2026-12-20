import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";
import { SkeletonGrid } from "../components/Skeleton";

import { api } from "../api/client";
import type { Petition } from "../api/types";
import { track, useFormAbandon } from "../tracking/tracker";

export default function Petitions() {
  const [petitions, setPetitions] = useState<Petition[]>([]);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Petition | null>(null);
  const [loading, setLoading] = useState(true);

  const [petitionsOpen, setPetitionsOpen] = useState(true);
  useEffect(() => { api.publicSettings().then((s) => setPetitionsOpen(s.petitions_open !== false)).catch(() => undefined); }, []);
  useEffect(() => {
    api
      .listPetitions()
      .then((r) => setPetitions(r.results.filter((p) => p.status !== "draft")))
      .catch(() => setError("Could not load petitions right now."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="list-page">
      <h1>Petitions &amp; advocacy campaigns</h1>
      <CmsSections pageKey="petitions" />
      <p>
        Petitions AIK is leading or endorsing. Signing uses strong verification: your national ID
        number (stored only as a secure hash — never the raw number) plus a one-time code sent to
        your phone or email.
      </p>
      {error && <p className="error">{error}</p>}
      {loading && <SkeletonGrid cards={4} />}
      <div className="card-grid" hidden={loading}>
        {petitions.map((p) => (
          <article key={p.slug} className="petition-card">
            {p.image_url && <a href={`/petitions/${p.slug}`} aria-label={`Open petition: ${p.title}`}><img loading="lazy" decoding="async" src={p.image_url} alt="" style={{ maxWidth: "100%", borderRadius: 8 }} /></a>}
            <h2><a href={`/petitions/${p.slug}`}>{p.title}</a></h2>
            <p>{p.summary}</p>
            <p>
              <strong>{p.signature_count.toLocaleString()}</strong> verified signatures
              {p.goal_count ? ` of ${p.goal_count.toLocaleString()} goal` : ""}
              {p.progress_pct !== null ? ` (${p.progress_pct}%)` : ""}
            </p>
            {p.goal_count > 0 && (
              <div className="progress" aria-label="Signature progress">
                <div style={{ width: `${Math.min(100, p.progress_pct ?? 0)}%` }} />
              </div>
            )}
            <p className="muted">Target: {p.target_authority} · Status: {p.status}</p>
            <a
              className="btn primary"
              href={`/petitions/${p.slug}`}
              onClick={() => track("petition_view", { slug: p.slug })}
            >
              {p.status === "live" ? "Sign this petition" : "View petition"}
            </a>
          </article>
        ))}
      </div>
      {!loading && petitions.length === 0 && !error && <p>No open petitions right now — subscribe to updates below.</p>}

      {selected && <PetitionDetail petition={selected} onSigned={() => {
        api.listPetitions().then((r) => {
          setPetitions(r.results.filter((x) => x.status !== "draft"));
          setSelected(r.results.find((x) => x.slug === selected.slug) ?? null);
        }).catch(() => undefined);
      }} />}
    </main>
  );
}

export function PetitionDetail({ petition, onSigned }: { petition: Petition; onSigned: () => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState<"phone" | "email">("phone");
  const [code, setCode] = useState("");
  const [county, setCounty] = useState("");
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ count: number; token: string } | null>(null);
  const [withdrawToken, setWithdrawToken] = useState("");
  useFormAbandon("petition_sign", String(step));
  const [petitionsOpen, setPetitionsOpen] = useState(true);
  useEffect(() => { api.publicSettings().then((s) => setPetitionsOpen(s.petitions_open !== false)).catch(() => undefined); }, []);

  async function requestCode() {
    setError("");
    const value = channel === "phone" ? phone : email;
    if (!value.trim()) return setError(channel === "phone" ? "Enter your phone number first." : "Enter your email first.");
    setBusy(true);
    try {
      await api.requestPetitionOtp(channel, value.trim());
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code.");
    } finally { setBusy(false); }
  }

  async function sign(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await api.signPetition(petition.slug, {
        full_name: fullName,
        id_number: idNumber,
        phone,
        email,
        otp_code: code,
        county,
        consent_comms: consent,
      });
      track("petition_sign", { slug: petition.slug });
      setDone({ count: res.signature_count, token: res.withdraw_token });
      setStep(3);
      onSigned();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record your signature.");
    } finally { setBusy(false); }
  }

  async function withdraw(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api.withdrawPetition(petition.slug, withdrawToken.trim());
      setDone(null);
      setStep(1);
      onSigned();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid withdrawal code.");
    }
  }

  return (
    <section className="form-card">
      <h2>{petition.title}</h2>
      <p>{petition.body}</p>
      <p><strong>The ask:</strong> {petition.the_ask}</p>
      <p><strong>To:</strong> {petition.target_authority}</p>

      {!petitionsOpen && <p className="error" role="alert">Signing is temporarily paused. This petition's progress and signatures remain visible below.</p>}
      {petition.updates && petition.updates.length > 0 && (
        <div className="form-card petition-updates">
          <h3>Petition updates</h3>
          {petition.updates.map((u) => (
            <article key={u.id} className="thread-msg">
              <strong>{u.title}</strong> <small className="muted">{new Date(u.created_at).toLocaleString()}</small>
              <p>{u.body}</p>
            </article>
          ))}
        </div>
      )}
      {petition.attachments && petition.attachments.length > 0 && (
        <div>
          <h3>Supporting files &amp; media</h3>
          <div className="card-grid">
            {petition.attachments.map((a) => (
              <article key={a.id}>
                {a.kind === "image" && a.file && (
                  <img src={a.file} alt={a.title} style={{ maxWidth: "100%", borderRadius: 8 }} />
                )}
                <p className="muted">{a.kind}</p>
                <h4>{a.title}</h4>
                {a.description && <p>{a.description}</p>}
                <p>
                  {a.file && <a href={a.file} target="_blank" rel="noreferrer">Open file →</a>}{" "}
                  {a.external_url && <a href={a.external_url} target="_blank" rel="noreferrer">Open link →</a>}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      {done && (
        <div className="status" role="status">
          <p>Asante! You are signature #{done.count.toLocaleString()}.</p>
          <p>
            Keep this withdrawal code to remove your signature later:{" "}
            <code>{done.token}</code>
          </p>
        </div>
      )}

      {petition.status === "live" && !done && petitionsOpen && (
        <form onSubmit={sign}>
          <h3>Sign this petition</h3>
          <label>
            Full name (as on ID) *
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </label>
          <label>
            National ID number *
            <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} required
              placeholder="Stored only as a secure hash — never your raw ID number" autoComplete="off" />
          </label>
          <label>
            Phone *
            <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={step === 2} />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={step === 2} />
          </label>
          <label>
            County
            <input value={county} onChange={(e) => setCounty(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            Keep me updated about this petition and AIK campaigns
          </label>

          <fieldset>
            <legend>Verify your contact ({step === 1 ? "step 1 of 3" : "step 2 of 3 — then review"})</legend>
            {step === 1 ? (
              <>
                <label>
                  Send the code by
                  <select value={channel} onChange={(e) => setChannel(e.target.value as "phone" | "email")}>
                    <option value="phone">SMS to my phone</option>
                    <option value="email">Email</option>
                  </select>
                </label>
                <button type="button" className="btn" onClick={() => void requestCode()} disabled={busy}>
                  Send verification code
                </button>
              </>
            ) : (
              <label>
                Enter the 6-digit code *
                <input value={code} onChange={(e) => setCode(e.target.value)} required inputMode="numeric" maxLength={6} />
              </label>
            )}
          </fieldset>

          {error && <p className="error">{error}</p>}
          {step === 2 && (
            <button type="button" className="btn primary" disabled={busy}
              onClick={() => {
                if (!code.trim()) { setError("Enter the 6-digit code first."); return; }
                setError(""); setStep(3);
              }}>
              Review my signature
            </button>
          )}
          {step === 3 && (
            <div className="form-card">
              <h4>Review before signing</h4>
              <p><strong>{fullName}</strong> · ID ••••{idNumber.slice(-4)}</p>
              <p>{phone}{email ? ` · ${email}` : ""}{county ? ` · ${county}` : ""}</p>
              <p className="muted">Signing: <strong>{petition.title}</strong></p>
              <div className="cta-row">
                <button type="button" className="btn" onClick={() => setStep(2)}>Back</button>
                <button type="submit" className="btn primary" disabled={busy}>
                  {busy ? "Signing…" : "Confirm my signature"}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      <form onSubmit={withdraw} className="form-card" style={{ marginTop: "1rem" }}>
        <h3>Withdraw your signature</h3>
        <label>
          Withdrawal code (shown when you signed)
          <input value={withdrawToken} onChange={(e) => setWithdrawToken(e.target.value)} required />
        </label>
        <button type="submit" className="btn">Withdraw signature</button>
      </form>
    </section>
  );
}
