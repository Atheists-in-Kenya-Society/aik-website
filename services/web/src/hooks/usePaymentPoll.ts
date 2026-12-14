import { useEffect, useRef, useState } from "react";

import { api } from "../api/client";
import type { PaymentStatus } from "../api/types";

export type PollState =
  | { phase: "idle" }
  | { phase: "waiting" }
  | { phase: "paid"; receipt: string | null }
  | { phase: "failed"; status: PaymentStatus }
  | { phase: "timeout" };

/** Polls the payments service until the STK transaction reaches a final state. */
export function usePaymentPoll() {
  const [state, setState] = useState<PollState>({ phase: "idle" });
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearInterval(timer.current), []);

  function start(checkoutId: string) {
    window.clearInterval(timer.current);
    setState({ phase: "waiting" });
    let tries = 0;
    timer.current = window.setInterval(async () => {
      tries += 1;
      try {
        const res = await api.paymentStatus(checkoutId);
        if (res.status === "paid") {
          window.clearInterval(timer.current);
          setState({ phase: "paid", receipt: res.mpesa_receipt });
        } else if (res.status !== "pending") {
          window.clearInterval(timer.current);
          setState({ phase: "failed", status: res.status });
        } else if (tries >= 18) {
          window.clearInterval(timer.current);
          setState({ phase: "timeout" });
        }
      } catch {
        /* keep polling — transient network errors are expected on mobile data */
      }
    }, 5000);
  }

  return { state, start };
}

export function pollMessage(state: PollState, paidText: string): string {
  switch (state.phase) {
    case "idle":
      return "";
    case "waiting":
      return "STK Push sent — enter your M-Pesa PIN on your phone…";
    case "paid":
      return paidText + (state.receipt ? ` Receipt: ${state.receipt}` : "");
    case "failed":
      return `Payment did not complete (${state.status}). Please try again or WhatsApp us on +254 799 919 666.`;
    case "timeout":
      return "Still waiting for M-Pesa confirmation. If you paid, keep your receipt — we will confirm by SMS.";
  }
}
