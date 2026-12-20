import { useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { loadCart, onCartChange, saveCart, type CartItem } from "../shop/cart";
import { useFormAbandon } from "../tracking/tracker";

/** Dedicated cart page: items → details → one STK Push → confirmation. */
export default function CartPage() {
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [error, setError] = useState("");
  const [refs, setRefs] = useState<string[]>([]);
  const [discountSaved, setDiscountSaved] = useState(0);
  const [busy, setBusy] = useState(false);
  const poll = usePaymentPoll();
  useFormAbandon("shop_checkout", step === 2 ? "checkout-details" : "cart");

  useEffect(() => onCartChange(() => setCart(loadCart())), []);
  useEffect(() => {
    if (poll.state.phase === "paid" && step === 2) {
      setStep(3);
      saveCart([]);
      setCart([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll.state.phase]);

  const subtotal = useMemo(() => cart.reduce((s, i) => s + i.price_ksh * i.qty, 0), [cart]);

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const res = await api.checkoutCart({
        items: cart.map((i) => (i.kind === "bundle" ? { bundle: i.id, quantity: i.qty } : { product: i.id, quantity: i.qty })),
        discount_code: discountCode, phone, email, name,
      });
      setRefs(res.references);
      if (res.discount_amount_ksh) setDiscountSaved(res.discount_amount_ksh);
      poll.start(res.checkout_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout could not start.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="list-page">
      <p><a href="/shop">← Continue shopping</a></p>
      <h1>Your cart</h1>

      <ol className="steps checkout-steps">
        <li className={step === 1 ? "active" : step > 1 ? "done" : ""}>1. Your cart</li>
        <li className={step === 2 ? "active" : step > 2 ? "done" : ""}>2. Checkout &amp; payment</li>
        <li className={step === 3 ? "active" : ""}>3. Confirmation</li>
      </ol>

      {step === 1 && (
        <section className="form-card" aria-label="Cart items">
          {cart.length === 0 ? (
            <div className="empty-state">
              <h2>Your cart is empty</h2>
              <p className="muted">Add products or bundles from the shop — they will appear here.</p>
              <a className="btn primary" href="/shop">Browse the shop</a>
            </div>
          ) : (
            <>
              {cart.map((item) => (
                <div key={`${item.kind}-${item.id}`} className="cart-row">
                  {item.image && <img src={item.image} alt="" className="cart-thumb" />}
                  <div className="cart-row-main">
                    <strong>{item.name}</strong>
                    <small className="muted">KES {item.price_ksh.toLocaleString()} · {item.kind}</small>
                  </div>
                  <span className="cart-qty">
                    <button type="button" className="btn small" onClick={() => saveCart(cart.map((c) => (c === item ? { ...c, qty: Math.max(1, c.qty - 1) } : c)))}>−</button>
                    {item.qty}
                    <button type="button" className="btn small" onClick={() => saveCart(cart.map((c) => (c === item ? { ...c, qty: Math.min(20, c.qty + 1) } : c)))}>+</button>
                  </span>
                  <strong>KES {(item.price_ksh * item.qty).toLocaleString()}</strong>
                  <button type="button" className="linklike" onClick={() => saveCart(cart.filter((c) => c !== item))}>Remove</button>
                </div>
              ))}
              <p><strong>Subtotal: KES {subtotal.toLocaleString()}</strong></p>
              <button type="button" className="btn primary" onClick={() => setStep(2)}>Proceed to checkout →</button>
            </>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="form-card checkout-process" aria-label="Checkout">
          <h2>Checkout details</h2>
          <div className="order-summary">
            {cart.map((i) => (
              <p key={`${i.kind}-${i.id}`}>{i.name} × {i.qty} <strong>KES {(i.price_ksh * i.qty).toLocaleString()}</strong></p>
            ))}
            <p><strong>Total: KES {subtotal.toLocaleString()}</strong> <span className="muted">(discount applied by the server below)</span></p>
          </div>
          <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label>Phone (M-Pesa) *<input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07…" /></label>
          <label>Email (for order updates)<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Discount / offer code<input value={discountCode} onChange={(e) => setDiscountCode(e.target.value.toUpperCase())} placeholder="WELCOME10" /></label>
          <p className="muted">One M-Pesa STK Push covers the whole cart. We&apos;ll send it to your phone next.</p>
          {poll.state.phase !== "idle" && (
            <p className="status" role="status">{pollMessage(poll.state, "Payment confirmed — thank you!")}</p>
          )}
          {error && <p className="error">{error}</p>}
          <div className="cta-row">
            <button type="button" className="btn" onClick={() => setStep(1)}>Back to cart</button>
            <button
              type="button" className="btn primary" disabled={busy || poll.state.phase === "waiting"}
              onClick={() => {
                if (!phone.trim()) { setError("Enter your M-Pesa phone number."); return; }
                void pay();
              }}
            >
              {poll.state.phase === "waiting" ? "Waiting for M-Pesa…" : "Pay with M-Pesa"}
            </button>
            {poll.state.phase === "failed" && (
              <button type="button" className="btn" onClick={() => void pay()}>Resend STK Push</button>
            )}
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="form-card checkout-done" aria-label="Order confirmation">
          <h2>Asante sana! 🎉</h2>
          <p>Your order{refs.length > 1 ? "s" : ""} {refs.join(", ")} {refs.length > 1 ? "are" : "is"} confirmed — a receipt is on its way by SMS/email.{discountSaved ? ` You saved KES ${discountSaved.toLocaleString()} with your discount.` : ""}</p>
          <div className="cta-row">
            <a className="btn primary" href="/shop?orders=1">Track my orders &amp; shipment</a>
            <a className="btn" href="/shop">Continue shopping</a>
          </div>
        </section>
      )}
    </main>
  );
}
