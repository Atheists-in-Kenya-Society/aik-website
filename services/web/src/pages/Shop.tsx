import { useEffect, useState } from "react";

import CmsSections from "../components/CmsSections";

import { api } from "../api/client";
import type { ShopProduct } from "../api/types";
import { pollMessage, usePaymentPoll } from "../hooks/usePaymentPoll";
import { track, useFormAbandon } from "../tracking/tracker";
import { addToCart, loadCart, onCartChange, saveCart, type CartItem } from "../shop/cart";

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
  const [cart, setCart] = useState<CartItem[]>(() => loadCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [histEmail, setHistEmail] = useState("");
  const [histPhone, setHistPhone] = useState("");
  const [histResults, setHistResults] = useState<Record<string, unknown>[]>([]);
  const [histError, setHistError] = useState("");
  const [pendingCartClear, setPendingCartClear] = useState(false);
  useEffect(() => onCartChange(() => setCart(loadCart())), []);
  useEffect(() => {
    if (poll.state.phase === "paid" && pendingCartClear) {
      saveCart([]);
      setCart([]);
      setPendingCartClear(false);
      setCartOpen(false);
    }
  }, [poll.state.phase, pendingCartClear]);

  const [shopOpen, setShopOpen] = useState(true);
  useEffect(() => {
    api.publicSettings().then((s) => setShopOpen(s.shop_open !== false)).catch(() => undefined);
    if (new URLSearchParams(window.location.search).get("orders") === "1") setOrdersOpen(true);
  }, []);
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
      <div className="cta-row shop-actions-bar">
        <button type="button" className="btn" onClick={() => { setCartOpen(!cartOpen); setOrdersOpen(false); }}>
          🛒 Cart{cart.length ? ` (${cart.reduce((s, i) => s + i.qty, 0)})` : ""}
        </button>
        <button type="button" className="btn" onClick={() => { setOrdersOpen(!ordersOpen); setCartOpen(false); }}>
          📦 My Orders
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="shop-grid">
        {products.map((p) => {
          const img = p.images?.[0]?.file || p.images?.[0]?.external_url || p.image_url;
          const discounted = p.active_discount_percent
            ? Math.round(p.price_ksh * (1 - p.active_discount_percent / 100)) : null;
          return (
          <article key={p.id} className="product-card">
            <a href={`/shop/${p.slug}`} className="product-card-imgwrap">
              {img ? <img src={img} alt={p.name} /> : <span className="product-card-placeholder">AIK</span>}
              {discounted && <span className="product-discount-badge">-{p.active_discount_percent}%</span>}
            </a>
            <div className="product-card-body">
              <p className="muted product-card-cat">{p.category_name || "Shop"}</p>
              <h2><a href={`/shop/${p.slug}`}>{p.name}</a></h2>
              <p className="product-card-desc">{p.description}</p>
              {p.avg_rating ? <p className="muted">★ {p.avg_rating} · {p.review_count} reviews</p> : <p className="muted">No reviews yet</p>}
              <p className="product-card-price">
                <strong>{discounted ? `KES ${discounted.toLocaleString()}` : `KES ${p.price_ksh.toLocaleString()}`}</strong>
                {discounted && <s className="muted"> {p.price_ksh.toLocaleString()}</s>}
                {p.stock > 0 ? <span className="muted"> · {p.stock} in stock</span> : <span className="error"> · out of stock</span>}
              </p>
              <div className="cta-row product-card-actions">
                <button type="button" className="btn small" disabled={p.stock === 0}
                  onClick={() => setCart(addToCart({ kind: "product", id: p.id, name: p.name, price_ksh: discounted ?? p.price_ksh, image: img || undefined }))}>
                  Add to cart
                </button>
                <button type="button" className="btn small primary" disabled={p.stock === 0}
                  onClick={() => {
                    setSelected(p.id); setSelectedBundle(null);
                    document.getElementById("shop-checkout")?.scrollIntoView({ behavior: "smooth" });
                  }}>
                  {selected === p.id ? "Selected ✓" : "Buy now"}
                </button>
              </div>
            </div>
          </article>
          );
        })}
      </div>
      {products.length === 0 && !error && <p>New products are coming soon — subscribe to the newsletter for the launch.</p>}

      {cartOpen && (
        <section className="form-card cart-drawer" aria-label="Shopping cart">
          <div className="mail-card-head">
            <h2>Your cart</h2>
            <button type="button" className="btn small" onClick={() => setCartOpen(false)}>Close</button>
          </div>
          {cart.length === 0 ? <p className="muted">Your cart is empty — add a product or bundle above.</p> : (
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
              <p><strong>Subtotal: KES {cart.reduce((s, i) => s + i.price_ksh * i.qty, 0).toLocaleString()}</strong> <span className="muted">(discount applied at checkout if you have a code)</span></p>
              <form onSubmit={async (e) => {
                e.preventDefault();
                setError("");
                try {
                  const res = await api.checkoutCart({
                    items: cart.map((i) => i.kind === "bundle" ? { bundle: i.id, quantity: i.qty } : { product: i.id, quantity: i.qty }),
                    discount_code: discountCode, phone, email, name,
                  });
                  if (res.discount_amount_ksh) setDiscountSaved(res.discount_amount_ksh);
                  setPendingCartClear(true);
                  poll.start(res.checkout_id);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Cart checkout could not start.");
                }
              }}>
                <label>Phone (M-Pesa) *<input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required /></label>
                <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
                <label>Discount / offer code<input value={discountCode} onChange={(e) => setDiscountCode(e.target.value.toUpperCase())} placeholder="WELCOME10" /></label>
                {poll.state.phase !== "idle" && (
                  <p className="status" role="status">{pollMessage(poll.state, "Asante! Your cart order is confirmed.")}</p>
                )}
                <button type="submit" className="btn primary" disabled={!shopOpen || poll.state.phase === "waiting"}>
                  Checkout cart with M-Pesa (one STK Push)
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {ordersOpen && (
        <section className="form-card orders-panel" aria-label="Order history">
          <div className="mail-card-head">
            <h2>My orders &amp; shipment progress</h2>
            <button type="button" className="btn small" onClick={() => setOrdersOpen(false)}>Close</button>
          </div>
          <p className="muted">Enter the email and phone used at checkout to see your orders and delivery progress.</p>
          <div className="cta-row">
            <input type="email" value={histEmail} onChange={(e) => setHistEmail(e.target.value)} placeholder="Email used at checkout" aria-label="Email used at checkout" />
            <input inputMode="tel" value={histPhone} onChange={(e) => setHistPhone(e.target.value)} placeholder="Phone used at checkout" aria-label="Phone used at checkout" />
            <button type="button" className="btn primary" onClick={async () => {
              setHistError("");
              try {
                const r = await api.orderHistory(histEmail, histPhone);
                setHistResults(r.results);
              } catch (err) {
                setHistResults([]);
                setHistError(err instanceof Error ? err.message : "Lookup failed.");
              }
            }}>Look up orders</button>
          </div>
          {histError && <p className="error">{histError}</p>}
          {histResults.map((o) => {
            const steps = (o.progress_steps as string[] | undefined) ?? [];
            const cur = Number(o.progress_step ?? -1);
            return (
              <article key={String(o.id)} className="order-card">
                <div className="mail-card-head">
                  <strong>{String(o.reference)}</strong>
                  <span className="muted">{String(o.product_name ?? o.bundle_name ?? "")} × {String(o.quantity)} · KES {Number(o.amount_ksh ?? 0).toLocaleString()}</span>
                </div>
                <div className="shipment-steps">
                  {steps.map((s, i) => (
                    <span key={s} className={i <= cur ? "ship-step done" : "ship-step"}>{s.replace(/_/g, " ")}</span>
                  ))}
                </div>
                <p className="muted">
                  Status: <strong>{String(o.status)}</strong>
                  {o.shipment_carrier ? ` · ${String(o.shipment_carrier)}` : ""}
                  {o.shipment_tracking_code ? ` · ${String(o.shipment_tracking_code)}` : ""}
                </p>
              </article>
            );
          })}
          {histResults.length === 0 && !histError && <p className="muted">No orders loaded yet — run a lookup above.</p>}
        </section>
      )}

      {bundles.length > 0 && (
        <>
          <h2>Bundles &amp; packages</h2>
          <div className="shop-grid">
            {bundles.map((b) => (
              <article key={String(b.id)} className="product-card bundle-card">
                {Boolean(b.image_url) && <img src={String(b.image_url)} alt="" style={{ maxWidth: "100%", borderRadius: 8 }} />}
                <h3>{cell(b.name)}</h3>
                <p>{cell(b.description)}</p>
                <p><strong>{b.price_ksh ? `KES ${Number(b.price_ksh).toLocaleString()}` : "Sum of items"}</strong></p>
                <div className="cta-row">
                  <button type="button" className="btn small" onClick={() => setCart(addToCart({
                    kind: "bundle", id: Number(b.id), name: String(b.name),
                    price_ksh: Number(b.price_ksh ?? 0), image: String(b.image_url ?? "") || undefined,
                  }))}>Add to cart</button>
                  <button type="button" className="btn small primary" onClick={() => { setSelectedBundle(Number(b.id)); setSelected(null); }}>
                    {selectedBundle === b.id ? "Selected ✓" : "Buy bundle"}
                  </button>
                </div>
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
        <form id="shop-checkout" onSubmit={checkout} className="form-card">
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
