import { useEffect, useMemo, useState } from "react";

import { api } from "../api/client";
import type { ShopProduct } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { addToCart, loadCart, onCartChange, saveCart, type CartItem } from "../shop/cart";

function Stars({ value }: { value: number }) {
  return <span className="stars" aria-label={`${value} stars`}>{"★".repeat(Math.max(0, Math.min(5, Math.round(value))))}{"☆".repeat(Math.max(0, 5 - Math.round(value)))}</span>;
}

type Tab = "reviews" | "cart" | "checkout";

export default function ProductDetail() {
  const slug = window.location.pathname.replace(/^\/shop\//, "").replace(/\/$/, "");
  const [product, setProduct] = useState<ShopProduct | null>(null);
  const [error, setError] = useState("");
  const [idx, setIdx] = useState(0);
  const [buyQty, setBuyQty] = useState(1);
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [added, setAdded] = useState(false);
  const [tab, setTab] = useState<Tab>("reviews");

  const [coStep, setCoStep] = useState<1 | 2 | 3>(1);
  const [coName, setCoName] = useState("");
  const [coPhone, setCoPhone] = useState("");
  const [coEmail, setCoEmail] = useState("");
  const [coDiscount, setCoDiscount] = useState("");
  const [coRefs, setCoRefs] = useState<string[]>([]);
  const [coBusy, setCoBusy] = useState(false);
  const poll = usePaymentPoll();

  const [reviews, setReviews] = useState<Record<string, unknown>[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState("");

  const [related, setRelated] = useState<ShopProduct[]>([]);

  useEffect(() => onCartChange(() => setCart(loadCart())), []);

  useEffect(() => {
    if (poll.state.phase === "paid" && coStep === 2) {
      setCoStep(3);
      saveCart([]);
      setCart([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll.state.phase]);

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

  function addThisToCart(goTab?: Tab) {
    const next = addToCart(
      { kind: "product", id: product!.id, name: product!.name, price_ksh: unitPrice, image: images[0] },
      buyQty,
    );
    setCart(next);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2500);
    if (goTab) {
      setTab(goTab);
      document.getElementById("product-panels")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  async function pay() {
    setCoBusy(true);
    setError("");
    try {
      const res = await api.checkoutCart({
        items: cart.map((i) => (i.kind === "bundle" ? { bundle: i.id, quantity: i.qty } : { product: i.id, quantity: i.qty })),
        discount_code: coDiscount, phone: coPhone, email: coEmail, name: coName,
      });
      setCoRefs(res.references);
      poll.start(res.checkout_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout could not start.");
    } finally {
      setCoBusy(false);
    }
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
      <p><a href="/shop">← Back to shop</a></p>

      {/* ── Product hero ─────────────────────────────────────────── */}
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
            <button type="button" className="btn" disabled={product.stock === 0} onClick={() => addThisToCart("cart")}>
              {added ? "Added ✓" : "Add to cart"}
            </button>
            <button type="button" className="btn primary" disabled={product.stock === 0} onClick={() => addThisToCart("checkout")}>
              Buy now — checkout
            </button>
          </div>
          <ul className="buy-trust">
            <li>🔒 Secure M-Pesa STK Push checkout</li>
            <li>📦 Track your order &amp; shipment in My Orders</li>
            <li>❤️ Every purchase funds AIK&apos;s mission</li>
          </ul>
        </div>
      </div>

      {/* ── Reviews / Cart / Checkout — one zone at a time ───────── */}
      <div id="product-panels" className="product-tabs-bar" role="tablist" aria-label="Product sections">
        <button type="button" role="tab" aria-selected={tab === "reviews"} className={tab === "reviews" ? "product-tab active" : "product-tab"} onClick={() => setTab("reviews")}>
          Reviews ({reviews.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === "cart"} className={tab === "cart" ? "product-tab active" : "product-tab"} onClick={() => setTab("cart")}>
          Cart{cartCount ? ` (${cartCount})` : ""}
        </button>
        <button type="button" role="tab" aria-selected={tab === "checkout"} className={tab === "checkout" ? "product-tab active" : "product-tab"} onClick={() => setTab("checkout")}>
          Checkout
        </button>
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

      {tab === "cart" && (
        <section className="tab-panel" aria-label="Your cart">
          {cart.length === 0 ? (
            <div className="form-card empty-state">
              <h3>Your cart is empty</h3>
              <p className="muted">Add this product (or anything from the shop) and it will appear here.</p>
              <a className="btn primary" href="/shop">Browse the shop</a>
            </div>
          ) : (
            <div className="form-card">
              <h3>Your cart ({cartCount})</h3>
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
              <div className="cta-row">
                <a className="btn" href="/shop">Continue shopping</a>
                <button type="button" className="btn primary" onClick={() => setTab("checkout")}>Proceed to checkout →</button>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === "checkout" && (
        <section className="tab-panel" aria-label="Checkout process">
          <div className="form-card checkout-process">
            <h2>Checkout</h2>
            <ol className="steps checkout-steps">
              <li className={coStep === 1 ? "active" : coStep > 1 ? "done" : ""}>1. Your details</li>
              <li className={coStep === 2 ? "active" : coStep > 2 ? "done" : ""}>2. Payment</li>
              <li className={coStep === 3 ? "active" : ""}>3. Confirmation</li>
            </ol>

            {cart.length === 0 && coStep === 1 ? (
              <div className="empty-state">
                <p className="muted">Your cart is empty — add something first, then checkout unfolds here step by step.</p>
                <button type="button" className="btn primary" onClick={() => setTab("cart")}>Go to my cart</button>
              </div>
            ) : coStep === 1 ? (
              <>
                <label>Full name<input value={coName} onChange={(e) => setCoName(e.target.value)} placeholder="Name for the order" /></label>
                <label>Phone (M-Pesa) *<input inputMode="tel" value={coPhone} onChange={(e) => setCoPhone(e.target.value)} placeholder="07…" /></label>
                <label>Email (for order updates)<input type="email" value={coEmail} onChange={(e) => setCoEmail(e.target.value)} /></label>
                <label>Discount / offer code<input value={coDiscount} onChange={(e) => setCoDiscount(e.target.value.toUpperCase())} placeholder="WELCOME10" /></label>
                {error && <p className="error">{error}</p>}
                <button
                  type="button" className="btn primary" disabled={!cart.length}
                  onClick={() => {
                    if (!coPhone.trim()) { setError("Enter your M-Pesa phone number to continue."); return; }
                    setError(""); setCoStep(2);
                  }}
                >
                  Review &amp; pay — KES {subtotal.toLocaleString()}
                </button>
              </>
            ) : coStep === 2 ? (
              <>
                <div className="order-summary">
                  {cart.map((i) => (
                    <p key={`${i.kind}-${i.id}`}>{i.name} × {i.qty} <strong>KES {(i.price_ksh * i.qty).toLocaleString()}</strong></p>
                  ))}
                  {coDiscount && <p className="muted">Discount code: {coDiscount} (applied by the server at payment)</p>}
                  <p><strong>Total: KES {subtotal.toLocaleString()}</strong></p>
                </div>
                <p className="muted">We&apos;ll send an M-Pesa STK Push to {coPhone} — enter your PIN to complete the order in one payment.</p>
                {poll.state.phase !== "idle" && (
                  <p className="status" role="status">{pollMessage(poll.state, "Payment confirmed — thank you!")}</p>
                )}
                {error && <p className="error">{error}</p>}
                <div className="cta-row">
                  <button type="button" className="btn" onClick={() => setCoStep(1)}>Back</button>
                  <button type="button" className="btn primary" disabled={coBusy || poll.state.phase === "waiting"} onClick={() => void pay()}>
                    {poll.state.phase === "waiting" ? "Waiting for M-Pesa…" : "Pay with M-Pesa"}
                  </button>
                  {poll.state.phase === "failed" && (
                    <button type="button" className="btn" onClick={() => void pay()}>Resend STK Push</button>
                  )}
                </div>
              </>
            ) : (
              <div className="checkout-done">
                <h3>Asante sana! 🎉</h3>
                <p>Your order{coRefs.length > 1 ? "s" : ""} {coRefs.join(", ")} {coRefs.length > 1 ? "are" : "is"} confirmed — a receipt is on its way by SMS/email.</p>
                <div className="cta-row">
                  <a className="btn primary" href="/shop?orders=1">Track my orders &amp; shipment</a>
                  <a className="btn" href="/shop">Continue shopping</a>
                </div>
              </div>
            )}
          </div>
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
