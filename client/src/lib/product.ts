import { Product } from '../types';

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
