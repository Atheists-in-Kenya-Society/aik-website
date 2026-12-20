import { useEffect, useState } from "react";

import { api, setToken } from "../../api/client";

type Row = Record<string, unknown>;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

export default function ProfilePanel({ onSaved }: { onSaved?: () => void }) {
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", bio: "" });
  const [meta, setMeta] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [deactPw, setDeactPw] = useState("");
  const [deactMsg, setDeactMsg] = useState("");

  useEffect(() => {
    api.staffProfile()
      .then((r) => {
        setMeta(r);
        setForm({
          first_name: String(r.first_name ?? ""),
          last_name: String(r.last_name ?? ""),
          email: String(r.email ?? ""),
          phone: String(r.phone ?? ""),
          bio: String(r.bio ?? ""),
        });
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your profile."));
  }, []);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.updateStaffProfile(form);
      setNotice("Profile updated.");
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function rotate() {
    if (!window.confirm("Rotate your sign-in token? Other devices will be signed out; this browser stays signed in with the new token.")) return;
    try {
      const res = await api.rotateToken();
      setToken(res.token);
      setNotice("Token rotated — this device stays signed in; other devices must sign in again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rotation failed.");
    }
  }

  const security = (meta?.security ?? {}) as Row;
  const membership = (meta?.membership ?? null) as Row | null;

  return (
    <>
      <div className="chart-grid">
        <section className="chart-card">
          <h2>Account</h2>
          <p><strong>{String(meta?.username ?? "…")}</strong></p>
          <p className="muted">
            {Array.isArray(meta?.groups) ? (meta.groups as string[]).join(", ") : "Staff"}
            {meta?.is_superuser ? " · Super Admin" : ""}
          </p>
          <p className="muted">Joined {meta?.date_joined ? new Date(String(meta.date_joined)).toLocaleDateString() : "—"}</p>
          {membership && (
            <p className="muted">
              Society membership: {String(membership.member_ref ?? "")} · {String(membership.membership_type ?? "")}
              {membership.role_title ? ` · ${String(membership.role_title)}` : ""} · {String(membership.status ?? "")}
            </p>
          )}
        </section>
        <section className="chart-card">
          <h2>Security</h2>
          <p>Authenticator (TOTP): <strong>{security.totp_enabled ? "Enabled" : "Not enabled"}</strong></p>
          <p>Email OTP verified: <strong>{security.email_verified || security.email_otp_verified ? "Yes" : "Pending first sign-in"}</strong></p>
          <p>Backup codes remaining: <strong>{cell(security.backup_codes_remaining)}</strong></p>
          {Boolean(security.must_setup_2fa) && <p className="error">Complete TOTP setup in Security &amp; sign-in to unlock the portal.</p>}
          <button type="button" className="btn small" onClick={() => void rotate()}>Rotate sign-in token</button>
        </section>
      </div>

      <section className="form-card">
        <h3>Profile picture &amp; account</h3>
        <div className="profile-avatar-row">
          {meta?.avatar_url ? (
            <img src={String(meta.avatar_url)} alt="Your profile picture" className="avatar-img" />
          ) : (
            <span className="avatar-placeholder" aria-hidden="true">{String(meta?.username ?? "?").slice(0, 1).toUpperCase()}</span>
          )}
          <div>
            <label className="btn small">
              📷 Update picture
              <input type="file" hidden accept="image/png,image/jpeg,image/gif,image/webp" aria-label="Upload profile picture"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  try {
                    const r = await api.uploadAvatar(f);
                    setMeta((m) => (m ? { ...m, avatar_url: r.avatar_url ?? null } : m));
                    setNotice("Profile picture updated.");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Picture upload failed.");
                  }
                }} />
            </label>
            {Boolean(meta?.avatar_url) && (
              <button type="button" className="btn small" onClick={async () => {
                await api.removeAvatar().catch(() => undefined);
                const r = await api.myProfile().catch(() => null);
                if (r) setMeta((m) => (m ? { ...m, avatar_url: r.avatar_url ?? null } : m));
              }}>Remove</button>
            )}
            <p className="muted">PNG, JPG, GIF or WebP, up to 5 MB.</p>
          </div>
        </div>
        <div className="danger-zone">
          <h3>Deactivate my account</h3>
          <p className="muted">
            Signs you out everywhere immediately. The account is permanently deleted
            after 90 days unless a Super Admin reactivates it sooner.
          </p>
          <label>Password<input type="password" value={deactPw} onChange={(e) => setDeactPw(e.target.value)} autoComplete="current-password" /></label>
          {deactMsg && <p className="error">{deactMsg}</p>}
          <button type="button" className="btn small danger" onClick={async () => {
            if (!deactPw) { setDeactMsg("Enter your password to confirm."); return; }
            if (!window.confirm("Deactivate your account? You will be signed out everywhere.")) return;
            try {
              await api.deactivateAccount(deactPw);
              setToken(null);
              window.location.href = "/staff";
            } catch (err) {
              setDeactMsg(err instanceof Error ? err.message : "Could not deactivate.");
            }
          }}>Deactivate account</button>
        </div>
      </section>

      <form onSubmit={save} className="form-card">
        <h3>Your details</h3>
        <div className="editor-row">
          <label>First name<input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></label>
          <label>Last name<input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></label>
        </div>
        <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Phone<input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+254 7…" /></label>
        <label>Bio<textarea rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="One or two lines colleagues see in the portal…" /></label>
        {error && <p className="error">{error}</p>}
        {notice && <p className="status">{notice}</p>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
      </form>
    </>
  );
}
