import { useState } from "react";

export interface WizardStep {
  key: string;
  title: string;
  render: () => React.ReactNode;
  /** Return an error message to block advancing, or null to proceed. */
  validate?: () => string | null;
}

interface Props {
  title: string;
  steps: WizardStep[];
  /** Rendered on the final auto-added Review step. */
  review: () => React.ReactNode;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
  onCancel?: () => void;
  busyLabel?: string;
}

/**
 * Multi-step creation shell used across the portal: numbered step rail,
 * per-step validation, and a mandatory Review step before confirming.
 */
export default function Wizard({ title, steps, review, confirmLabel = "Create", onConfirm, onCancel, busyLabel }: Props) {
  const all = [...steps, { key: "review", title: "Review & confirm", render: review }];
  const [idx, setIdx] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isReview = idx === all.length - 1;

  async function next() {
    const step = all[idx];
    const problem = step.validate ? step.validate() : null;
    if (problem) { setError(problem); return; }
    setError("");
    if (isReview) {
      setBusy(true);
      try {
        await onConfirm();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not complete. Please review and try again.");
      } finally {
        setBusy(false);
      }
      return;
    }
    setIdx(idx + 1);
  }

  return (
    <div className="wizard form-card">
      <div className="wizard-head">
        <h3>{title}</h3>
        <span className="muted">Step {idx + 1} of {all.length}: {all[idx].title}</span>
      </div>
      <ol className="wizard-steps">
        {all.map((s, i) => (
          <li key={s.key} className={i === idx ? "active" : i < idx ? "done" : ""}>
            <button type="button" onClick={() => { if (i < idx) setIdx(i); }} disabled={i >= idx}>
              {i + 1}. {s.title}
            </button>
          </li>
        ))}
      </ol>
      <div className="wizard-body">{all[idx].render()}</div>
      {error && <p className="error">{error}</p>}
      <div className="cta-row wizard-nav">
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        {idx > 0 && (
          <button type="button" className="btn" onClick={() => { setError(""); setIdx(idx - 1); }}>Back</button>
        )}
        <button type="button" className="btn primary" disabled={busy} onClick={() => void next()}>
          {busy ? (busyLabel ?? "Please wait…") : isReview ? confirmLabel : "Continue"}
        </button>
      </div>
    </div>
  );
}
