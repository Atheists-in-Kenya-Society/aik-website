import { useEffect, useState } from "react";
import QRCodeSVG from "react-qr-code";

import { api } from "../api/client";

/**
 * Mandatory TOTP enrollment flow shown immediately after sign-in when a
 * staff account has no authenticator yet — it replaces the portal until
 * setup completes: 1) scan the QR code, 2) verify a 6-digit code,
 * 3) save one-time backup codes.
 */
export default function TotpSetup({ onComplete, onSignOut }: { onComplete: () => void; onSignOut?: () => void }) {
  const [step, setStep] = useState(1);
  const [secret, setSecret] = useState("");
  const [otpauthUrl, setOtpauthUrl] = useState("");
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [savedCodes, setSavedCodes] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.staffSecurity({ action: "setup" })
      .then((res) => {
        setSecret(String(res.secret ?? ""));
        setOtpauthUrl(String(res.otpauth_url ?? ""));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not start authenticator setup."));
  }, []);

  async function verify() {
    setBusy(true);
    setError("");
    try {
      const res = await api.staffSecurity({ action: "confirm", code });
      setBackupCodes(Array.isArray(res.backup_codes) ? (res.backup_codes as string[]) : []);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That code didn't match — try the current code from your app.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="totp-flow-page">
      <div className="totp-flow-card form-card">
        <div className="totp-flow-head">
          <img src="/aik-logo.png" alt="AIK logo" className="footer-logo" />
          <div>
            <h1>Set up two-factor authentication</h1>
            <p className="muted">Required for all AIK staff accounts — it takes a minute and protects members, donations and records.</p>
          </div>
          {onSignOut && (
            <button type="button" className="btn small" onClick={onSignOut}>Sign out</button>
          )}
        </div>

        <ol className="steps totp-steps">
          <li className={step === 1 ? "active" : step > 1 ? "done" : ""}>1. Scan QR code</li>
          <li className={step === 2 ? "active" : step > 2 ? "done" : ""}>2. Verify code</li>
          <li className={step === 3 ? "active" : ""}>3. Backup codes</li>
        </ol>

        {step === 1 && (
          <div className="totp-step">
            <p>Open your authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) and scan this QR code:</p>
            <div className="totp-qr">
              {otpauthUrl ? <QRCodeSVG value={otpauthUrl} size={220} /> : <p className="muted">Generating QR code…</p>}
            </div>
            <details>
              <summary>Can't scan? Enter the setup key manually</summary>
              <code className="totp-secret">{secret}</code>
              <p className="muted">Account: AIK Staff Portal · Works with any TOTP authenticator app.</p>
            </details>
            <button type="button" className="btn primary" disabled={!otpauthUrl} onClick={() => setStep(2)}>
              I've scanned it — continue
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="totp-step">
            <p>Enter the current 6-digit code shown in your authenticator app for AIK:</p>
            <label>
              6-digit code
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="totp-code-input"
              />
            </label>
            {error && <p className="error">{error}</p>}
            <div className="cta-row">
              <button type="button" className="btn" onClick={() => setStep(1)}>Back</button>
              <button type="button" className="btn primary" disabled={busy || code.length !== 6} onClick={() => void verify()}>
                {busy ? "Verifying…" : "Verify & enable 2FA"}
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="totp-step">
            <h2>Save your backup codes</h2>
            <p>Each code works once if you lose your authenticator. Store them somewhere safe — they won't be shown again.</p>
            <code className="backup-codes">{backupCodes.join("  ")}</code>
            <label className="check">
              <input type="checkbox" checked={savedCodes} onChange={(e) => setSavedCodes(e.target.checked)} />
              I've saved these codes somewhere safe
            </label>
            <div className="cta-row">
              <button type="button" className="btn primary" disabled={!savedCodes} onClick={onComplete}>
                Finish — enter the portal
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
