import { useEffect, useState } from "react";

import { api } from "../api/client";
import type { ShopProduct } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";

export default function ProductDetail() {
  const slug = window.location.pathname.replace(/^\/shop\//, "").replace(/\/$/, "");
  const [product, setProduct] = useState<ShopProduct | null>(null);
  const [error, setError] = useState("");
  const [idx, setIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [discountSaved, setDiscountSaved] = useState(0);
  const [reviews, setReviews] = useState<Record<string, unknown>[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [related, setRelated] = useState<ShopProduct[]>([]);
  const poll = usePaymentPoll();

  useEffect(() => {
    api.getProduct(slug)
      .then(async (p) => {
        setProduct(p);
        const rev = await api.listReviews(p.id).catch(() => null);
        if (rev) setReviews(rev.results);
        const list = await api.listProducts().catch(() => null);
        if (list) setRelated(list.results.filter((x) => x.id !== p.id).slice(0, 3));
      })
      .catch(() => setError("This product could not be found."));
  }, [slug]);

  if (error) return <main className="narrow"><p className="error">{error}</p><p><a href="/shop">← Back to shop</a></p></main>;
  if (!product) return <main className="narrow"><p className="muted">Loading product…</p></main>;

  const images = [
    ...(product.images ?? []).map((i) => i.file || i.external_url),
    ...(product.image_url ? [product.image_url] : []),
  ].filter(Boolean) as string[];
  const cur = images[Math.min(idx, Math.max(0, images.length - 1))];

  async function checkout(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.shopCheckout({ product: product!.id, quantity, phone, email, name, discount_code: discountCode });
      if (res.discount_amount_ksh) setDiscountSaved(res.discount_amount_ksh);
      poll.start(res.checkout_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout could not start.");
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.createReview({ product: product!.id, author_name: reviewName, rating: reviewRating, comment: reviewText });
      setReviewText("");
      const rev = await api.listReviews(product!.id);
      setReviews(rev.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit review.");
    }
  }

  return (
    <main>
      <p><a href="/shop">← Back to shop</a></p>
      <div className="product-detail-grid">
        <div>
          {cur && <img src={cur} alt={product.name} className="product-detail-img" />}
          {images.length > 1 && (
            <div className="cta-row" style={{ justifyContent: "center" }}>
              <button type="button" className="btn small" onClick={() => setIdx((idx - 1 + images.length) % images.length)}>←</button>
              <span className="muted">{idx + 1} / {images.length}</span>
              <button type="button" className="btn small" onClick={() => setIdx((idx + 1) % images.length)}>→</button>
            </div>
          )}
          <div className="product-thumbs">
            {images.map((src, i) => (
              <button key={i} type="button" onClick={() => setIdx(i)} className={i === idx ? "active" : ""}>
                <img src={src} alt="" />
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="muted">{product.category_name || "Shop"}</p>
          <h1>{product.name}</h1>
          {product.avg_rating ? <p className="muted">★ {product.avg_rating} · {product.review_count} reviews</p> : null}
          <p>{product.description}</p>
          <p><strong className="big">KES {product.price_ksh.toLocaleString()}</strong> {product.stock > 0 ? <span className="muted">· {product.stock} in stock</span> : <span className="muted">· out of stock</span>}</p>
          <form onSubmit={checkout} className="form-card">
            <label>Quantity<input type="number" min={1} max={20} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} /></label>
            <label>Discount / offer code<input value={discountCode} onChange={(e) => setDiscountCode(e.target.value.toUpperCase())} placeholder="WELCOME10" /></label>
            <label>Phone (M-Pesa) *<input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></label>
            <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            {poll.state.phase !== "idle" && (
              <p className="status" role="status">
                {pollMessage(poll.state, `Asante! Your order is confirmed.${discountSaved ? ` You saved KES ${discountSaved.toLocaleString()}.` : ""}`)}
              </p>
            )}
            <button type="submit" className="btn primary" disabled={product.stock === 0}>
              {product.stock === 0 ? "Out of stock" : `Pay KES ${(product.price_ksh * quantity).toLocaleString()} with M-Pesa`}
            </button>
          </form>
        </div>
      </div>

      <section>
        <h2>Reviews</h2>
        {reviews.length === 0 && <p className="muted">No reviews yet — be the first.</p>}
        {reviews.map((r) => (
          <div key={String(r.id)} className="thread-msg">
            <strong>{String(r.author_name)} · {"★".repeat(Number(r.rating ?? 0))}</strong>
            {Boolean(r.is_verified_purchase) && <span className="muted"> (verified purchase)</span>}
            <p>{String(r.comment ?? "")}</p>
          </div>
        ))}
        <form onSubmit={submitReview} className="form-card">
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

      {related.length > 0 && (
        <section>
          <h2>You may also like</h2>
          <div className="card-grid">
            {related.map((r) => (
              <article key={r.id}>
                <h3><a href={`/shop/${r.slug}`}>{r.name}</a></h3>
                <p>KES {r.price_ksh.toLocaleString()}</p>
              </article>
            ))}
          </div>
        </section>
      )}
      {error && <p className="error">{error}</p>}
    </main>
  );
}
