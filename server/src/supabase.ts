import { createClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Service-role client. Bypasses Row Level Security, so it must live ONLY on the
 * server and the key must never reach the browser. All authorization is enforced
 * by the requireOwner middleware before any write reaches this client.
 */
export const supabase = createClient(env.supabaseUrl, env.supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export const PRODUCT_BUCKET = 'product-images';
