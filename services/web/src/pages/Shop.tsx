import { useEffect, useMemo, useState } from "react";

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
  const [shopQuery, setShopQuery] = useState("");
  const [shopCategory, setShopCategory] = useState("All");
  const [shopSort, setShopSort] = useState("featured");
  const categoryNames = useMemo(
    () => ["All", ...Array.from(new Set(products.map((x) => x.category_name || "Shop")))],
    [products],
  );
  const visibleProducts = useMemo(() => {
    const q = shopQuery.trim().toLowerCase();
    let list = products.filter((x) =>
      (shopCategory === "All" || (x.category_name || "Shop") === shopCategory) &&
      (!q || `${x.name} ${x.description}`.toLowerCase().includes(q)));
    if (shopSort === "price-asc") list = [...list].sort((a, b) => a.price_ksh - b.price_ksh);
    if (shopSort === "price-desc") list = [...list].sort((a, b) => b.price_ksh - a.price_ksh);
    if (shopSort === "rating") list = [...list].sort((a, b) => (b.avg_rating ?? 0) - (a.avg_rating ?? 0));
    if (shopSort === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [products, shopQuery, shopCategory, shopSort]);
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
      <div className="shop-toolbar">
        <div className="filter-tabs shop-category-tabs" role="tablist" aria-label="Filter by category">
          {categoryNames.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={shopCategory === c}
              className={shopCategory === c ? "filter-tab active" : "filter-tab"}
              onClick={() => setShopCategory(c)}>{c}</button>
          ))}
        </div>
        <div className="shop-toolbar-tools">
          <input type="search" value={shopQuery} onChange={(e) => setShopQuery(e.target.value)} placeholder="Search products…" aria-label="Search products" />
          <select value={shopSort} onChange={(e) => setShopSort(e.target.value)} aria-label="Sort products">
            <option value="featured">Featured</option>
            <option value="name">Name A–Z</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="rating">Top rated</option>
          </select>
          <button type="button" className="btn small shop-icon-btn" onClick={() => { setCartOpen(!cartOpen); setOrdersOpen(false); }} aria-label="Open cart">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="20" r="1.4" /><circle cx="18" cy="20" r="1.4" /><path d="M2.5 3h2.2l2.4 12.4a1.6 1.6 0 0 0 1.6 1.3h7.9a1.6 1.6 0 0 0 1.6-1.3L20 7H6" /></svg>
            Cart{cart.length ? ` (${cart.reduce((s, i) => s + i.qty, 0)})` : ""}
          </button>
          <button type="button" className="btn small shop-icon-btn" onClick={() => { setOrdersOpen(!ordersOpen); setCartOpen(false); }} aria-label="My orders">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 8v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8" /><path d="m3 8 2.5-4.5A1.4 1.4 0 0 1 6.7 3h10.6a1.4 1.4 0 0 1 1.2.5L21 8M10 12h4" /></svg>
            My Orders
          </button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="shop-grid">
        {visibleProducts.map((p) => {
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
                {p.stock === 0 ? <span className="muted">Out of stock</span> : (
                  <a className="btn small primary" href={`/shop/${p.slug}`}>Buy now</a>
                )}
              </div>
            </div>
          </article>
          );
        })}
      </div>
      {visibleProducts.length === 0 && !error && <p className="muted">No products match — try a different search or category.</p>}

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
