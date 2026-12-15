import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";

import { api } from "../api/client";
import type { ShopProduct } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { track, useFormAbandon } from "../tracking/tracker";

function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

export default function Shop() {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [bundles, setBundles] = useState<Record<string, unknown>[]>([]);
  const [selectedBundle, setSelectedBundle] = useState<number | null>(null);
  const [discountCode, setDiscountCode] = useState("");
  const [discountSaved, setDiscountSaved] = useState(0);
  const [reviews, setReviews] = useState<Record<string, unknown>[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const poll = usePaymentPoll();
  useFormAbandon("shop_checkout", "checkout");

  const [shopOpen, setShopOpen] = useState(true);
  useEffect(() => { api.publicSettings().then((s) => setShopOpen(s.shop_open !== false)).catch(() => undefined); }, []);
  useEffect(() => {
    api.listBundles().then((r) => setBundles(r.results)).catch(() => setBundles([]));
    api
      .listProducts()
      .then((r) => {
        setProducts(r.results);
        if (r.results[0]) setSelected(r.results[0].id);
      })
      .catch(() => setError("Shop is loading — please try again shortly."));
  }, []);

  useEffect(() => {
    if (!selected) { setReviews([]); return; }
    api.listReviews(selected).then((r) => setReviews(r.results)).catch(() => setReviews([]));
  }, [selected]);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    try {
      await api.createReview({ product: selected, author_name: reviewName, rating: Number(reviewRating), comment: reviewText });
      setReviewText("");
      const r = await api.listReviews(selected);
      setReviews(r.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit review.");
    }
  }

  async function checkout(e: React.FormEvent) {
    e.preventDefault();
    if (!selected && !selectedBundle) return;
    setError("");
    track("shop_checkout");
    try {
      const res = await api.shopCheckout(selectedBundle
        ? { bundle: selectedBundle, quantity, phone, email, name, discount_code: discountCode }
        : { product: selected, quantity, phone, email, name, discount_code: discountCode });
      if (res.discount_amount_ksh) setDiscountSaved(res.discount_amount_ksh);
      poll.start(res.checkout_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout could not start.");
    }
  }

  return (
    <main>
      <h1>Shop</h1>
      <CmsSections pageKey="shop" />
      <p>Merchandise and materials supporting AIK — pay with M-Pesa STK Push.</p>
      {!shopOpen && <p className="error" role="alert">The shop is temporarily paused — please check back soon.</p>}
      {error && <p className="error">{error}</p>}
      <div className="card-grid">
        {products.map((p) => (
          <article key={p.id}>
            {(p.images?.[0]?.file || p.images?.[0]?.external_url || p.image_url) && (
              <img src={p.images?.[0]?.file || p.images?.[0]?.external_url || p.image_url} alt={p.name} style={{ maxWidth: "100%", borderRadius: 8 }} />
            )}
            <h2><a href={`/shop/${p.slug}`}>{p.name}</a></h2>
            <p>{p.description}</p>
            <p>
              <strong>KES {p.price_ksh.toLocaleString()}</strong>
              {p.stock > 0 ? ` · ${p.stock} in stock` : ""}
            </p>
            {p.avg_rating ? <p className="muted">★ {p.avg_rating} ({p.review_count})</p> : null}
            <button className="btn" onClick={() => { setSelected(p.id); setSelectedBundle(null); }}>
              {selected === p.id ? "Selected ✓" : "Buy this"}
            </button>
          </article>
        ))}
      </div>
      {products.length === 0 && !error && <p>New products are coming soon — subscribe to the newsletter for the launch.</p>}

      {bundles.length > 0 && (
        <>
          <h2>Bundles &amp; packages</h2>
          <div className="card-grid">
            {bundles.map((b) => (
              <article key={String(b.id)}>
                {Boolean(b.image_url) && <img src={String(b.image_url)} alt="" style={{ maxWidth: "100%", borderRadius: 8 }} />}
                <h3>{cell(b.name)}</h3>
                <p>{cell(b.description)}</p>
                <p><strong>{b.price_ksh ? `KES ${Number(b.price_ksh).toLocaleString()}` : "Sum of items"}</strong></p>
                <button type="button" className="btn" onClick={() => { setSelectedBundle(Number(b.id)); setSelected(null); }}>
                  {selectedBundle === b.id ? "Selected ✓" : "Buy this bundle"}
                </button>
              </article>
            ))}
          </div>
        </>
      )}

      {selected && !selectedBundle && (
        <section className="form-card">
          <h2>Reviews</h2>
          {reviews.length === 0 && <p className="muted">No published reviews yet.</p>}
          {reviews.map((r) => (
            <div key={String(r.id)} className="thread-msg">
              <strong>{cell(r.author_name)} · {"★".repeat(Number(r.rating ?? 0))}</strong>
              {Boolean(r.is_verified_purchase) && <span className="muted"> (verified purchase)</span>}
              <p>{cell(r.comment)}</p>
            </div>
          ))}
          <form onSubmit={submitReview}>
            <label>Your name<input value={reviewName} onChange={(e) => setReviewName(e.target.value)} required /></label>
            <label>Rating
              <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}
              </select>
            </label>
            <label>Review<textarea rows={2} value={reviewText} onChange={(e) => setReviewText(e.target.value)} /></label>
            <button type="submit" className="btn small">Submit review</button>
          </form>
        </section>
      )}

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
            Discount / offer code
            <input value={discountCode} onChange={(e) => setDiscountCode(e.target.value.toUpperCase())} placeholder="WELCOME10" />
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
              {pollMessage(poll.state, `Asante! Your order is confirmed.${discountSaved ? ` You saved KES ${discountSaved.toLocaleString()} with your discount.` : ""}`)}
            </p>
          )}
          <button type="submit" className="btn primary" disabled={!shopOpen}>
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
