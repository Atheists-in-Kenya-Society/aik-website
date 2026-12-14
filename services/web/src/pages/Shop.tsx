import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { ShopProduct } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { track } from "../tracking/tracker";

export default function Shop() {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const poll = usePaymentPoll();

  useEffect(() => {
    api
      .listProducts()
      .then((r) => {
        setProducts(r.results);
        if (r.results[0]) setSelected(r.results[0].id);
      })
      .catch(() => setError("Shop is loading — please try again shortly."));
  }, []);

  async function checkout(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setError("");
    track("shop_checkout");
    try {
      const res = await api.shopCheckout({ product: selected, quantity, phone, email, name });
      poll.start(res.checkout_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout could not start.");
    }
  }

  return (
    <main>
      <h1>Shop</h1>
      <p>Merchandise and materials supporting AIK — pay with M-Pesa STK Push.</p>
      {error && <p className="error">{error}</p>}
      <div className="card-grid">
        {products.map((p) => (
          <article key={p.id}>
            {p.image_url && <img src={p.image_url} alt={p.name} style={{ maxWidth: "100%", borderRadius: 8 }} />}
            <h2>{p.name}</h2>
            <p>{p.description}</p>
            <p>
              <strong>KES {p.price_ksh.toLocaleString()}</strong>
              {p.stock > 0 ? ` · ${p.stock} in stock` : ""}
            </p>
            <button className="btn" onClick={() => setSelected(p.id)}>
              {selected === p.id ? "Selected ✓" : "Buy this"}
            </button>
          </article>
        ))}
      </div>
      {products.length === 0 && !error && <p>New products are coming soon — subscribe to the newsletter for the launch.</p>}

      {products.length > 0 && (
        <form onSubmit={checkout} className="form-card">
          <h2>Checkout</h2>
          <label>
            Product
            <select value={selected ?? ""} onChange={(e) => setSelected(Number(e.target.value))}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — KES {p.price_ksh.toLocaleString()}
                </option>
              ))}
            </select>
          </label>
          <label>
            Quantity
            <input type="number" min={1} max={20} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
          </label>
          <label>
            Phone (M-Pesa) *
            <input inputMode="tel" placeholder="07XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          </label>
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {poll.state.phase !== "idle" && (
            <p className="status" role="status">
              {pollMessage(poll.state, "Asante! Your order is confirmed.")}
            </p>
          )}
          <button type="submit" className="btn primary">
            Pay with M-Pesa
          </button>
        </form>
      )}
          <ShopTrackOrder />
    </main>
  );
}


export function ShopTrackOrder() {
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState("");
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setResult(""); setErr("");
    try {
      const r = await api.shopOrderLookup(reference.trim(), phone);
      setResult(
        `Order ${r.status}` +
          (r.payment_status ? ` · payment ${r.payment_status}` : "") +
          (r.mpesa_receipt ? ` · M-Pesa receipt ${r.mpesa_receipt}` : ""),
      );
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Order not found for that phone.");
    }
  }

  return (
    <form onSubmit={submit} className="form-card">
      <h2>Track your order</h2>
      <label>
        Order reference (e.g. SHOP-…)
        <input value={reference} onChange={(e) => setReference(e.target.value)} required />
      </label>
      <label>
        Phone used at checkout
        <input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      </label>
      {result && <p className="status">{result}</p>}
      {err && <p className="error">{err}</p>}
      <button type="submit" className="btn">Track order</button>
    </form>
  );
}
