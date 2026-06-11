import { createClient } from '@supabase/supabase-js';
import { config } from '../config';

// Used only for owner authentication (login / session). All product data flows
// through our own API, not directly through this client.
export const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey);
