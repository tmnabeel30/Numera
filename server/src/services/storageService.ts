import { supabase, PRODUCT_BUCKET } from '../supabase';

export async function uploadImage(buffer: Buffer, contentType: string): Promise<string> {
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
