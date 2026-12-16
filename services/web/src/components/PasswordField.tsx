import { useState } from "react";

/**
 * Password input with show/hide toggle, plus a live strength checklist
 * mirroring the server-side validators (12+ chars, not common, not
 * numbers-only, not similar to username/email). The server remains the
 * authority — this checklist is guidance while typing.
 */

const COMMON = new Set([
  "password", "password1", "password123", "123456", "1234567", "12345678",
  "123456789", "1234567890", "12345", "123123", "111111", "qwerty", "qwerty123",
  "letmein", "admin", "admin123", "secret", "secret123", "iloveyou", "welcome",
  "monkey", "dragon", "football", "baseball", "sunshine", "master", "shadow",
  "superman", "trustno1", "aik123", "kenya123", "changeme", "default", "test123",
]);

export function passwordChecks(pw: string, username = "", email = ""): { label: string; ok: boolean }[] {
  const lower = pw.toLowerCase();
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  const similar = [username.toLowerCase(), local].some(
    (s) => s.length >= 3 && (lower.includes(s) || s.includes(lower) && lower.length >= 4),
  );
  return [
    { label: "At least 12 characters", ok: pw.length >= 12 },
    { label: "Not a common password", ok: pw.length > 0 && !COMMON.has(lower) },
    { label: "Not just numbers", ok: pw.length > 0 && !/^\d+$/.test(pw) },
    { label: "Not similar to your username or email", ok: pw.length > 0 && !similar },
  ];
}

export function PasswordStrength({ password, username = "", email = "" }: {
  password: string;
  username?: string;
  email?: string;
}) {
  if (!password) return null;
  const checks = passwordChecks(password, username, email);
  return (
    <ul className="pw-strength" aria-live="polite">
      {checks.map((c) => (
        <li key={c.label} className={c.ok ? "ok" : "todo"}>
          <span aria-hidden="true">{c.ok ? "✓" : "○"}</span> {c.label}
        </li>
      ))}
    </ul>
  );
}

export default function PasswordField({
  label, value, onChange, required, autoComplete, minLength, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  autoComplete?: string;
  minLength?: number;
  placeholder?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <label>
      {label}
      <span className="pw-wrap">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          autoComplete={autoComplete}
          minLength={minLength}
          placeholder={placeholder}
        />
        <button
          type="button"
          className="pw-toggle"
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          onClick={() => setShow((s) => !s)}
        >
          {show ? "🙈" : "👁"}
        </button>
      </span>
    </label>
  );
}
