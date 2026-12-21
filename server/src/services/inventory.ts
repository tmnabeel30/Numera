import { Product, StockCounts, UNSIZED_STOCK_KEY } from '../types';

/**
 * Stock rules, shared by product edits and orders.
 *
 * A size (or a piece without sizes) is "counted" when it has an entry in `stock`.
 * When counts change, availability follows them: 0 left → that size is sold out
 * (or the whole piece, if it has no sizes); more than 0 → available again.
 * Sizes that are not counted keep the owner's own in-stock / sold-out switch.
 * The storefront keeps reading only `sold_out` and `sold_out_sizes`.
 */
type StockFields = Pick<Product, 'sizes' | 'sold_out_sizes' | 'sold_out'> & { stock?: StockCounts | null };

export function cleanStock(stock: unknown): StockCounts {
  const out: StockCounts = {};
  if (!stock || typeof stock !== 'object' || Array.isArray(stock)) return out;
  for (const [k, v] of Object.entries(stock as Record<string, unknown>)) {
    const n = Number(v);
    if (k && Number.isFinite(n)) out[k] = Math.max(0, Math.floor(n));
  }
  return out;
}

/** Stock kept only for sizes the piece has, and availability flags derived from the counts. */
export function withStockFlags(p: StockFields): { stock: StockCounts; sold_out: boolean; sold_out_sizes: string[] } {
  const all = cleanStock(p.stock);
  const sizes = p.sizes ?? [];
  if (sizes.length > 0) {
    const stock: StockCounts = {};
    for (const s of sizes) if (s in all) stock[s] = all[s];
    const out = new Set(p.sold_out_sizes ?? []);
    for (const s of sizes) {
      if (!(s in stock)) continue;
      if (stock[s] <= 0) out.add(s);
      else out.delete(s);
    }
    return { stock, sold_out: Boolean(p.sold_out), sold_out_sizes: sizes.filter((s) => out.has(s)) };
  }
  const stock: StockCounts = {};
  if (UNSIZED_STOCK_KEY in all) stock[UNSIZED_STOCK_KEY] = all[UNSIZED_STOCK_KEY];
  const sold_out = UNSIZED_STOCK_KEY in stock ? stock[UNSIZED_STOCK_KEY] <= 0 : Boolean(p.sold_out);
  return { stock, sold_out, sold_out_sizes: [] };
}

/** The stock key an order line uses, or null when that line isn't counted. */
export function stockKey(p: Pick<Product, 'sizes'> & { stock?: StockCounts | null }, size?: string): string | null {
  const stock = cleanStock(p.stock);
  const key = (p.sizes ?? []).length > 0 ? size ?? '' : UNSIZED_STOCK_KEY;
  return key && key in stock ? key : null;
}
