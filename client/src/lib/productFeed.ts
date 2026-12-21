import { config } from '../config';
import { Product } from '../types';

/**
 * How the shop reads its catalogue, so a sleeping API never leaves the page empty.
 *
 * - The last catalogue a visitor saw is kept in localStorage and shown at once on the
 *   next visit, then refreshed in the background.
 * - Fresh data is asked from two places at once: our API, and Supabase directly (the
 *   same `products` table the API reads, through the public read-only key). Whichever
 *   answers first wins. On Render's free plan the API can take ~50 s to wake up;
 *   Supabase never sleeps, so the catalogue arrives in about a second either way.
 */

const CACHE_KEY = 'numera:catalog:v1';

/** Pieces the owner hid in the app stay off the shop, whichever source answered. */
const onShop = (p: Product) => p.listed !== false;
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Cached = { at: number; products: Product[] };

export function cachedProducts(): Product[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Cached;
    if (!Array.isArray(c.products) || Date.now() - c.at > CACHE_MAX_AGE_MS) return null;
    return c.products.filter(onShop);
  } catch {
    return null;
  }
}

function remember(products: Product[]): void {
  try {
    const entry: Cached = { at: Date.now(), products };
    localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    /* storage full or blocked: the shop still works without the cache */
  }
}

/** First fulfilled promise wins; rejects only when every one fails (Promise.any, ES2020-safe). */
function firstOk<T>(attempts: Promise<T>[]): Promise<T> {
  return new Promise((resolve, reject) => {
    let failed = 0;
    let firstError: unknown;
    for (const a of attempts) {
      a.then(resolve, (e) => {
        if (failed === 0) firstError = e;
        if (++failed === attempts.length) reject(firstError);
      });
    }
  });
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}

const hasSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey);

function fromSupabase(query: string): Promise<Product[]> {
  if (!hasSupabase) return Promise.reject(new Error('Supabase not configured'));
  return fetch(`${config.supabaseUrl}/rest/v1/products?${query}`, {
    headers: { apikey: config.supabaseAnonKey, Authorization: `Bearer ${config.supabaseAnonKey}` },
  })
    .then((r) => json<Product[]>(r))
    .then((rows) => {
      if (!Array.isArray(rows)) throw new Error('Unexpected catalogue reply');
      return rows;
    });
}

/** The full catalogue, in the shop's own order. */
export async function fetchProducts(): Promise<Product[]> {
  const viaApi = fetch(`${config.apiUrl}/products`)
    .then((r) => json<Product[]>(r))
    .then((rows) => {
      if (!Array.isArray(rows)) throw new Error('Unexpected catalogue reply');
      return rows;
    });
  const products = (await firstOk([viaApi, fromSupabase('select=*&order=sort_order.asc')])).filter(onShop);
  remember(products);
  return products;
}

/** One piece: from the saved catalogue if it is there, else from whichever source answers first. */
export function cachedProduct(id: string): Product | null {
  return cachedProducts()?.find((p) => p.id === id) ?? null;
}

export async function fetchProduct(id: string): Promise<Product> {
  const viaApi = fetch(`${config.apiUrl}/products/${encodeURIComponent(id)}`).then((r) => json<Product>(r));
  const viaDb = fromSupabase(`select=*&id=eq.${encodeURIComponent(id)}&limit=1`).then((rows) => {
    if (!rows[0]) throw new Error('Not found');
    return rows[0];
  });
  const product = await firstOk([viaApi, viaDb]);
  if (!onShop(product)) throw new Error('Not on the shop');
  return product;
}

let woken = false;
/**
 * Start waking the API as soon as someone opens the shop, so it is awake by the time
 * they check out or log in. Fire-and-forget: nothing waits on it.
 */
export function wakeApi(): void {
  if (woken || typeof fetch === 'undefined') return;
  woken = true;
  fetch(`${config.apiUrl}/health`, { cache: 'no-store' }).catch(() => {});
}
