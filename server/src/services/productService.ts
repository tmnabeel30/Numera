import { supabase } from '../supabase';
import { Product, ProductInput } from '../types';
import { removeImageByUrl } from './storageService';

export async function listProducts(): Promise<Product[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Product[];
}

export async function getProduct(id: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return (data as Product) ?? null;
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const { data, error } = await supabase.from('products').insert(input).select().single();
  if (error) throw error;
  return data as Product;
}

/** Every photo a product references — gallery plus the legacy single field. */
function galleryOf(p: Product | null): string[] {
  if (!p) return [];
  const urls = Array.isArray(p.image_urls) ? [...p.image_urls] : [];
  if (p.image_url && !urls.includes(p.image_url)) urls.push(p.image_url);
  return urls.filter(Boolean);
}

export async function updateProduct(id: string, input: Partial<ProductInput>): Promise<Product> {
  const existing = await getProduct(id);

  const { data, error } = await supabase
    .from('products')
    .update(input)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;

  // Clean up photos that were removed, so storage doesn't fill with orphans.
  if (input.image_urls !== undefined || input.image_url !== undefined) {
    const kept = galleryOf(data as Product);
    const removed = galleryOf(existing).filter((url) => !kept.includes(url));
    for (const url of removed) await removeImageByUrl(url);
  }

  return data as Product;
}

export async function deleteProduct(id: string): Promise<void> {
  const existing = await getProduct(id);

  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) throw error;

  for (const url of galleryOf(existing)) await removeImageByUrl(url);
}
