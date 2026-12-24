import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import { CartItem, Product } from '../types';
import { fetchProducts } from './productFeed';
import { lineOut, stockLeft } from './product';

const STORAGE_KEY = 'numera-cart';
export const MAX_QTY = 20;

/** The most of one line a customer can order: what the shop has counted, else MAX_QTY. */
export const maxFor = (p: Product, size?: string) => Math.max(1, Math.min(MAX_QTY, stockLeft(p, size) ?? MAX_QTY));

/** One bag line per product+size combination. */
const sameLine = (i: CartItem, productId: string, size?: string) =>
  i.product.id === productId && (i.size ?? '') === (size ?? '');

interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  /** True when a piece in the bag has sold out since it was added. */
  hasSoldOut: boolean;
  isOpen: boolean;
  add: (product: Product, qty?: number, size?: string) => void;
  setQty: (productId: string, size: string | undefined, qty: number) => void;
  remove: (productId: string, size?: string) => void;
  clear: () => void;
  openCart: () => void;
  closeCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function load(): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
    return Array.isArray(parsed)
      ? parsed.filter((i) => i?.product?.id && Number.isInteger(i.qty) && i.qty > 0)
      : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(load);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* storage blocked: the bag still works until the tab closes */
    }
  }, [items]);

  // A bag can sit for days: bring its prices and stock up to date with the shop.
  const hasItems = items.length > 0;
  useEffect(() => {
    if (!hasItems) return;
    let live = true;
    fetchProducts()
      .then((all) => {
        if (!live || all.length === 0) return;
        const byId = new Map(all.map((p) => [p.id, p]));
        setItems((prev) =>
          prev.map((i) => {
            const product = byId.get(i.product.id) ?? { ...i.product, sold_out: true };
            return { ...i, product, qty: Math.min(i.qty, maxFor(product, i.size)) };
          }),
        );
      })
      .catch(() => {
        /* keep what we have; the server checks again when the order is placed */
      });
    return () => {
      live = false;
    };
  }, [hasItems, isOpen]);

  const add = useCallback((product: Product, qty = 1, size?: string) => {
    setItems((prev) => {
      const existing = prev.find((i) => sameLine(i, product.id, size));
      if (existing) {
        return prev.map((i) =>
          sameLine(i, product.id, size)
            ? { ...i, product, qty: Math.min(i.qty + qty, maxFor(product, size)) }
            : i,
        );
      }
      return [...prev, { product, qty: Math.min(qty, maxFor(product, size)), ...(size ? { size } : {}) }];
    });
  }, []);

  const setQty = useCallback((productId: string, size: string | undefined, qty: number) => {
    setItems((prev) =>
      qty < 1
        ? prev.filter((i) => !sameLine(i, productId, size))
        : prev.map((i) =>
            sameLine(i, productId, size) ? { ...i, qty: Math.min(qty, maxFor(i.product, size)) } : i,
          ),
    );
  }, []);

  const remove = useCallback((productId: string, size?: string) => {
    setItems((prev) => prev.filter((i) => !sameLine(i, productId, size)));
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);

  const value = useMemo<CartContextValue>(() => {
    const count = items.reduce((n, i) => n + i.qty, 0);
    const subtotal = items.reduce((sum, i) => sum + Number(i.product.price) * i.qty, 0);
    const hasSoldOut = items.some((i) => lineOut(i.product, i.size));
    return { items, count, subtotal, hasSoldOut, isOpen, add, setQty, remove, clear, openCart, closeCart };
  }, [items, isOpen, add, setQty, remove, clear, openCart, closeCart]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
