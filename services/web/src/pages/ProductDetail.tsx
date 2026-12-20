import { useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import type { ShopProduct } from "../api/types";
import { addToCart, loadCart, onCartChange, type CartItem } from "../shop/cart";

function Stars({ value }: { value: number }) {
  return <span className="stars" aria-label={`${value} stars`}>{"★".repeat(Math.max(0, Math.min(5, Math.round(value))))}{"☆".repeat(Math.max(0, 5 - Math.round(value)))}</span>;
}

type Tab = "reviews";

export default function ProductDetail() {
  const slug = window.location.pathname.replace(/^\/shop\//, "").replace(/\/$/, "");
  const [product, setProduct] = useState<ShopProduct | null>(null);
  const [error, setError] = useState("");
  const [idx, setIdx] = useState(0);
  const [buyQty, setBuyQty] = useState(1);
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [added, setAdded] = useState(false);
  const [tab, setTab] = useState<Tab>("reviews");

  const [zoom, setZoom] = useState(false);

  const [reviews, setReviews] = useState<Record<string, unknown>[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");

  const [related, setRelated] = useState<ShopProduct[]>([]);

  useEffect(() => onCartChange(() => setCart(loadCart())), []);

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

  const subtotal = useMemo(() => cart.reduce((s, i) => s + i.price_ksh * i.qty, 0), [cart]);
  const cartCount = cart.reduce((s, i) => s + i.qty, 0);

  if (error) return <main className="narrow"><p className="error">{error}</p><p><a href="/shop">← Back to shop</a></p></main>;
  if (!product) return <main className="narrow"><p className="muted">Loading product…</p></main>;

  const images = [
    ...(product.images ?? []).map((i) => i.file || i.external_url),
    ...(product.image_url ? [product.image_url] : []),
  ].filter(Boolean) as string[];
  const cur = images[Math.min(idx, Math.max(0, images.length - 1))];
  const discounted = product.active_discount_percent
    ? Math.round(product.price_ksh * (1 - product.active_discount_percent / 100)) : null;
  const unitPrice = discounted ?? product.price_ksh;
  const ratingDist = [5, 4, 3, 2, 1].map((s) => ({
    stars: s,
    count: reviews.filter((r) => Number(r.rating) === s).length,
  }));

  function addThisToCart(goCart?: boolean) {
    const next = addToCart(
      { kind: "product", id: product!.id, name: product!.name, price_ksh: unitPrice, image: images[0] },
      buyQty,
    );
    setCart(next);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2500);
    if (goCart) window.location.assign("/cart");
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    try {
      await api.createReview({ product: product.id, author_name: reviewName, rating: reviewRating, comment: reviewText });
      setReviewText("");
      const rev = await api.listReviews(product.id);
      setReviews(rev.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit review.");
    }
  }

  return (
    <main>
      {zoom && cur && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Product image" onClick={() => setZoom(false)}>
          <div className="modal-panel zoom-panel" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setZoom(false)} aria-label="Close image">×</button>
            <img src={cur} alt={product.name} className="zoom-img" />
          </div>
        </div>
      )}
      <p><a href="/shop">← Back to shop</a></p>

      {/* ── Product hero ─────────────────────────────────────────── */}
      <div className="product-detail-grid">
        <div>
          {cur && (
            <button type="button" className="product-detail-zoom" onClick={() => setZoom(true)} aria-label="Enlarge product image">
              <img src={cur} alt={product.name} className="product-detail-img" fetchPriority="high" />
            </button>
          )}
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
                <img src={src} alt="" loading="lazy" decoding="async" />
              </button>
            ))}
          </div>
        </div>

        <div className="form-card buy-panel">
          <p className="muted product-card-cat">{product.category_name || "Shop"}</p>
          <h1>{product.name}</h1>
          {product.avg_rating ? (
            <p><Stars value={product.avg_rating} /> <span className="muted">{product.avg_rating} · {product.review_count} reviews</span></p>
          ) : (
            <p className="muted">No reviews yet — be the first below.</p>
          )}
          <p className="buy-price">
            <strong className="big">KES {unitPrice.toLocaleString()}</strong>
            {discounted && <><s className="muted"> KES {product.price_ksh.toLocaleString()}</s> <span className="product-discount-badge inline">-{product.active_discount_percent}%</span></>}
          </p>
          <p>{product.description}</p>
          <p className="muted">{product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}</p>

          <label>
            Quantity
            <span className="qty-stepper">
              <button type="button" className="btn small" onClick={() => setBuyQty(Math.max(1, buyQty - 1))}>−</button>
              <input type="number" min={1} max={20} value={buyQty} onChange={(e) => setBuyQty(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} aria-label="Quantity" />
              <button type="button" className="btn small" onClick={() => setBuyQty(Math.min(20, buyQty + 1))}>+</button>
            </span>
          </label>
          <div className="cta-row">
            <button type="button" className="btn" disabled={product.stock === 0} onClick={() => addThisToCart()}>
              {added ? "Added ✓" : "Add to cart"}
            </button>
            <button type="button" className="btn primary" disabled={product.stock === 0} onClick={() => addThisToCart(true)}>
              Buy now →
            </button>
          </div>
          <ul className="buy-trust">
            <li>🔒 Secure M-Pesa STK Push checkout</li>
            <li>📦 Track your order &amp; shipment in My Orders</li>
            <li>❤️ Every purchase funds AIK&apos;s mission</li>
          </ul>
        </div>
      </div>

      {/* ── Reviews + a single link to the cart page (one checkout path) ── */}
      <div id="product-panels" className="product-tabs-bar" role="tablist" aria-label="Product sections">
        <button type="button" role="tab" aria-selected={tab === "reviews"} className={tab === "reviews" ? "product-tab active" : "product-tab"} onClick={() => setTab("reviews")}>
          Reviews ({reviews.length})
        </button>
        <a className="product-tab" href="/cart">
          Cart{cartCount ? ` (${cartCount})` : ""} → checkout
        </a>
      </div>

      {tab === "reviews" && (
        <section className="tab-panel" aria-label="Reviews">
          <div className="reviews-summary">
            <div className="reviews-score">
              <span className="big">{product.avg_rating ?? "—"}</span>
              {product.avg_rating ? <Stars value={product.avg_rating} /> : null}
              <p className="muted">{product.review_count ?? reviews.length} reviews</p>
            </div>
            <div className="reviews-bars">
              {ratingDist.map((d) => (
                <div key={d.stars} className="bar-row">
                  <span className="bar-label">{d.stars}★</span>
                  <span className="bar-track"><span className="bar-fill" style={{ width: `${reviews.length ? (100 * d.count) / reviews.length : 0}%` }} /></span>
                  <strong>{d.count}</strong>
                </div>
              ))}
            </div>
          </div>

          {reviews.length === 0 && <p className="muted">No reviews yet — be the first to share yours after purchase.</p>}
          {reviews.map((r) => (
            <article key={String(r.id)} className="review-card">
              <div className="review-head">
                <span className="chat-avatar" data-hue={String(r.author_name ?? "").length % 5}>
                  {String(r.author_name ?? "?").slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong>{String(r.author_name)}</strong>
                  <span className="muted"> · <Stars value={Number(r.rating ?? 0)} /></span>
                  {Boolean(r.is_verified_purchase) && <span className="verified-badge">✓ Verified purchase</span>}
                </div>
              </div>
              <p>{String(r.comment ?? "")}</p>
            </article>
          ))}

          <form onSubmit={submitReview} className="form-card review-form">
            <h3>Write a review</h3>
            <label>Your name<input value={reviewName} onChange={(e) => setReviewName(e.target.value)} required /></label>
            <label>Rating
              <select value={reviewRating} onChange={(e) => setReviewRating(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}
              </select>
            </label>
            <label>Review<textarea rows={3} value={reviewText} onChange={(e) => setReviewText(e.target.value)} placeholder="What did you think of the quality, fit, delivery?" /></label>
            <button type="submit" className="btn small">Submit review</button>
          </form>
        </section>
      )}

      {related.length > 0 && (
        <section>
          <h2>You may also like</h2>
          <div className="shop-grid">
            {related.map((r) => (
              <article key={r.id} className="product-card">
                <a href={`/shop/${r.slug}`} className="product-card-imgwrap">
                  {(r.images?.[0]?.file || r.images?.[0]?.external_url || r.image_url) ? (
                    <img src={r.images?.[0]?.file || r.images?.[0]?.external_url || r.image_url} alt={r.name} />
                  ) : <span className="product-card-placeholder">AIK</span>}
                </a>
                <div className="product-card-body">
                  <h3><a href={`/shop/${r.slug}`}>{r.name}</a></h3>
                  <p><strong>KES {r.price_ksh.toLocaleString()}</strong></p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {error && <p className="error">{error}</p>}
    </main>
  );
}
