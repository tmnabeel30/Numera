/** All values here are public — they ship to the browser. */
export const config = {
  apiUrl: import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
  whatsappNumber: import.meta.env.VITE_WHATSAPP_NUMBER ?? '919311805570',
  shopAddress:
    import.meta.env.VITE_SHOP_ADDRESS ??
    'Sultanate Plaza, Batla House, Jamia Nagar, New Delhi — 110025',
  shopHours: import.meta.env.VITE_SHOP_HOURS ?? 'Open daily · 11 AM – 9 PM',
  deliveryNote: import.meta.env.VITE_DELIVERY_NOTE ?? 'Hand delivery across Delhi',
};
