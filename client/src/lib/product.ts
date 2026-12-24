import type { Product } from '../types';
import { parseSpecs } from './specs.js';

/**
 * A product's full photo gallery, tolerating rows created before the
 * gallery column existed (falls back to the single image_url).
 */
export function galleryOf(p: Product): string[] {
  if (Array.isArray(p.image_urls) && p.image_urls.length > 0) return p.image_urls;
  return p.image_url ? [p.image_url] : [];
}

export function sizesOf(p: Product): string[] {
  return Array.isArray(p.sizes) ? p.sizes : [];
}

/** True when the item is on sale (old price set and higher than current). */
export function onSale(p: Product): boolean {
  return p.original_price != null && Number(p.original_price) > Number(p.price);
}

/** True when a specific size of this product is out of stock. */
export function sizeOut(p: Product, size: string): boolean {
  return Array.isArray(p.sold_out_sizes) && p.sold_out_sizes.includes(size);
}

/** True when every listed size is out of stock (treated like sold out for ordering). */
export function allSizesOut(p: Product): boolean {
  const sizes = Array.isArray(p.sizes) ? p.sizes : [];
  return sizes.length > 0 && sizes.every((s) => sizeOut(p, s));
}

/** Names typed in capitals read as shouting on a card: show them in title case. */
export function tidyName(name: string): string {
  const n = name.trim();
  if (n !== n.toUpperCase() || !/[A-Z]{4}/.test(n)) return n;
  return n.toLowerCase().replace(/(^|[\s\-(&/])([a-z])/g, (_m, before: string, letter: string) => before + letter.toUpperCase());
}

/** Whole-number discount for the sale badge (rounded down, so it never overstates). */
export function percentOff(p: Product): number {
  if (!onSale(p)) return 0;
  return Math.max(1, Math.floor((1 - Number(p.price) / Number(p.original_price)) * 100));
}

/** Not orderable: the piece, the chosen size, or every size is gone. */
export function lineOut(p: Product, size?: string): boolean {
  return p.sold_out || allSizesOut(p) || (size ? sizeOut(p, size) : false) || stockLeft(p, size) === 0;
}

/** Pieces left for a size, or null when the shop isn't counting this one. */
export function stockLeft(p: Product, size?: string | null): number | null {
  if (!p.stock || Object.keys(p.stock).length === 0) return null;
  const key = sizesOf(p).length > 0 ? size : '_';
  if (!key || p.stock[key] === undefined) return null;
  return Number(p.stock[key]);
}

export const pieceTitle = (p: Product, type: string) => `${p.name} | ${type} in Delhi | Numera`;

/** One line about a piece, for search results and shared links. */
export function pieceDescription(p: Product, type: string): string {
  let facts = '';
  for (const r of parseSpecs(p.description).rows) {
    const next = `${facts ? `${facts}. ` : ''}${r.label}: ${r.value}`;
    if (next.length > 110) break;
    facts = next;
  }
  return `${p.name}, ₹${Number(p.price).toLocaleString('en-IN')}. ${facts || type}. Pay online or on delivery, with free delivery in Delhi.`;
}
