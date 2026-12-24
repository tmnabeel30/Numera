import { config } from '../config';
import { Product } from '../types';
import { tidyName } from './product';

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
const tidy = (p: Product): Product => ({ ...p, name: tidyName(p.name) });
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

/** Rows the public read-only key may see. */
export async function readTable<T>(table: string, query: string): Promise<T[]> {
  if (!hasSupabase) throw new Error('Supabase not configured');
  const rows = await fetch(`${config.supabaseUrl}/rest/v1/${table}?${query}`, {
    headers: { apikey: config.supabaseAnonKey, Authorization: `Bearer ${config.supabaseAnonKey}` },
  }).then((r) => json<T[]>(r));
  if (!Array.isArray(rows)) throw new Error('Unexpected reply');
  return rows;
}

const fromSupabase = (query: string) => readTable<Product>('products', query);

const FRESH_MS = 60_000;
let recent: { at: number; request: Promise<Product[]> } | null = null;

/** The full catalogue. The header, page and bag all ask at once, so one request serves them all. */
export function fetchProducts(): Promise<Product[]> {
  if (recent && Date.now() - recent.at < FRESH_MS) return recent.request;
  const request = loadProducts();
  const entry = { at: Date.now(), request };
  recent = entry;
  request.catch(() => {
    if (recent === entry) recent = null;
  });
  return request;
}

async function loadProducts(): Promise<Product[]> {
  const viaApi = fetch(`${config.apiUrl}/products`)
    .then((r) => json<Product[]>(r))
    .then((rows) => {
      if (!Array.isArray(rows)) throw new Error('Unexpected catalogue reply');
      return rows;
    });
  const products = (await firstOk([viaApi, fromSupabase('select=*&order=sort_order.asc')])).filter(onShop).map(tidy);
  remember(products);
  return products;
}

/** One piece: from the saved catalogue if it is there, else from whichever source answers first. */
export function cachedProduct(id: string): Product | null {
  // A shared link arrives with its piece already in the page (see api/piece.ts).
  const sent = (window as Window & { __piece?: Product }).__piece;
  if (sent?.id === id) return sent;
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
  return tidy(product);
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
