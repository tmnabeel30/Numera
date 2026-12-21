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

/**
 * Where the full-quality original of a web photo is kept: "abc.jpg" -> "abc.full.jpg".
 * The shop shows the web copy everywhere and loads this one only in the full-screen zoom.
 */
export function fullPathFor(path: string): string {
  return path.replace(/(\.[a-z0-9]+)?$/i, (ext) => `.full${ext}`);
}

/**
 * Upload a product photo. The shop gets a web-sized copy (returned URL); when that copy
 * differs from what was uploaded, the original is kept beside it for the zoom view.
 */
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

  if (optimized) {
    // Best effort: without the original, the zoom simply shows the web copy.
    const { error: fullError } = await supabase.storage
      .from(PRODUCT_BUCKET)
      .upload(fullPathFor(path), original, { contentType: originalType, upsert: true });
    if (fullError) {
      // eslint-disable-next-line no-console
      console.warn('Could not keep the full-quality original:', fullError.message);
    }
  }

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
  // The full-quality original goes with it (removing a file that isn't there is fine).
  const { error } = await supabase.storage.from(PRODUCT_BUCKET).remove([path, fullPathFor(path)]);
  if (error) {
    // eslint-disable-next-line no-console
    console.warn('Could not remove product image:', error.message);
  }
}
