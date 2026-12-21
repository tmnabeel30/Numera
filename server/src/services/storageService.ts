import sharp from 'sharp';
import { supabase, PRODUCT_BUCKET } from '../supabase';

/** Product photos are shown at most ~1200 px wide; bigger or high-quality files only slow the shop. */
const MAX_SIDE = 1400;
const JPEG_QUALITY = 82;

/**
 * Re-encode a photo as a web-sized JPEG (EXIF rotation applied, transparency on white).
 * Returns null when the photo can't be read or the result would not be smaller.
 */
export async function optimizeImage(buffer: Buffer): Promise<{ buffer: Buffer; contentType: string } | null> {
  try {
    const out = await sharp(buffer, { failOn: 'none' })
      .rotate()
      .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
    return out.length < buffer.length ? { buffer: out, contentType: 'image/jpeg' } : null;
  } catch {
    return null;
  }
}

/** Upload a product photo, compressed for the web first. Returns its public URL. */
export async function uploadImage(original: Buffer, originalType: string): Promise<string> {
  const optimized = await optimizeImage(original);
  const buffer = optimized?.buffer ?? original;
  const contentType = optimized?.contentType ?? originalType;
  const ext = contentType === 'image/png' ? 'png' : 'jpg';
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage
    .from(PRODUCT_BUCKET)
    .upload(path, buffer, { contentType, upsert: false });
  if (error) throw error;

  const { data } = supabase.storage.from(PRODUCT_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/** Public image URLs look like ".../object/public/product-images/<path>". */
export function storagePathFromUrl(url: string): string | null {
  const marker = `/${PRODUCT_BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : url.slice(i + marker.length);
}

/** Best-effort delete — a leftover file is harmless next to a failed product op. */
export async function removeImageByUrl(url: string): Promise<void> {
  const path = storagePathFromUrl(url);
  if (!path) return;
  const { error } = await supabase.storage.from(PRODUCT_BUCKET).remove([path]);
  if (error) {
    // eslint-disable-next-line no-console
    console.warn('Could not remove product image:', error.message);
  }
}
