import { supabase } from '../supabase';
import { listProducts } from './productService';
import { optimizeImage, storagePathFromUrl, uploadImage } from './storageService';

/** Photos above this size get a web-sized copy. Typical shop photos are ~100 KB. */
const OVERSIZED_BYTES = 250 * 1024;

async function sizeOf(url: string): Promise<number | null> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const len = Number(res.headers.get('content-length'));
    return res.ok && len > 0 ? len : null;
  } catch {
    return null;
  }
}

/**
 * Give every oversized product photo a compressed copy and point the product at it.
 * Runs in the background after start-up; it is idempotent (new copies are small), only
 * touches photos in our own storage bucket, and leaves the original files in place.
 */
export async function shrinkOversizedProductPhotos(): Promise<void> {
  const products = await listProducts();
  let replaced = 0;
  for (const p of products) {
    const urls = p.image_urls?.length ? p.image_urls : p.image_url ? [p.image_url] : [];
    if (!urls.length) continue;
    let changed = false;
    const next: string[] = [];
    for (const url of urls) {
      const size = storagePathFromUrl(url) ? await sizeOf(url) : null;
      if (!size || size <= OVERSIZED_BYTES) {
        next.push(url);
        continue;
      }
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`download ${res.status}`);
        const original = Buffer.from(await res.arrayBuffer());
        const optimized = await optimizeImage(original);
        if (!optimized || optimized.buffer.length > original.length * 0.8) {
          next.push(url);
          continue;
        }
        // uploadImage makes the same web copy and keeps this original beside it for the zoom.
        next.push(await uploadImage(original, res.headers.get('content-type') || 'image/jpeg'));
        changed = true;
        replaced++;
        // eslint-disable-next-line no-console
        console.log(
          `Photo for "${p.name}": ${Math.round(original.length / 1024)} KB -> ${Math.round(optimized.buffer.length / 1024)} KB`,
        );
      } catch (e) {
        // eslint-disable-next-line no-console
        console.warn(`Could not shrink a photo of "${p.name}":`, (e as Error).message);
        next.push(url);
      }
    }
    if (changed) {
      const { error } = await supabase
        .from('products')
        .update({ image_urls: next, image_url: next[0] })
        .eq('id', p.id);
      if (error) {
        // eslint-disable-next-line no-console
        console.warn(`Could not save smaller photos for "${p.name}":`, error.message);
      }
    }
  }
  if (replaced) {
    // eslint-disable-next-line no-console
    console.log(`Shrunk ${replaced} oversized product photo(s).`);
  }
}
