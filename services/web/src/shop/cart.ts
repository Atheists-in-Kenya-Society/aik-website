export interface CartItem {
  kind: "product" | "bundle";
  id: number;
  name: string;
  price_ksh: number;
  image?: string;
  qty: number;
}

const KEY = "aik_cart";
const EVENT = "aik-cart-changed";

export function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]): void {
  localStorage.setItem(KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function addToCart(item: Omit<CartItem, "qty">, qty = 1): CartItem[] {
  const cart = loadCart();
  const existing = cart.find((c) => c.kind === item.kind && c.id === item.id);
  const next = existing
    ? cart.map((c) => (c === existing ? { ...c, qty: Math.min(20, c.qty + qty) } : c))
    : [...cart, { ...item, qty }];
  saveCart(next);
  return next;
}

export function onCartChange(cb: () => void): () => void {
  const handler = () => cb();
  window.addEventListener(EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
