import type { Product } from '../src/types.js';

declare const process: { env: Record<string, string | undefined> };

/** Pieces straight from the shop's database with the public read-only key, so nothing waits for the sleeping API. */
export async function readProducts(query: string): Promise<Product[]> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Database address is not set');
  const res = await fetch(`${url}/rest/v1/products?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`Database answered ${res.status}`);
  return ((await res.json()) as Product[]).filter((p) => p.listed !== false);
}

export const SITE = (process.env.VITE_SITE_URL ?? 'https://numeraboutique.in').replace(/\/$/, '');
