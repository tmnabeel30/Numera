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
  deliveryNote: import.meta.env.VITE_DELIVERY_NOTE ?? 'Free hand delivery across Delhi',
  /** Public storefront URL, e.g. https://numeraboutique.in — used in share messages. */
  siteUrl: (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, '') ?? '',
  /** Top-ribbon campaign line. Change it per season (Shaadi, Ramadan, Eid…). */
  promo:
    import.meta.env.VITE_PROMO_TEXT ??
    'Shaadi & Eid 2027 collection is in · Free delivery across Delhi · Pay online or on delivery · We ship worldwide',
  instagramUrl: import.meta.env.VITE_INSTAGRAM_URL ?? '',
  /** WhatsApp Channel invite link (wa.me channel / whatsapp.com/channel/...). */
  whatsappChannelUrl: import.meta.env.VITE_WHATSAPP_CHANNEL_URL ?? '',
  /** Google Maps link to the shop (directions). */
  mapsUrl:
    import.meta.env.VITE_MAPS_URL ??
    'https://www.google.com/maps/search/?api=1&query=Sultanate+Plaza+Batla+House+Jamia+Nagar+New+Delhi',
  /** Google Business Profile "write a review" link. Hidden until set. */
  reviewUrl: import.meta.env.VITE_GOOGLE_REVIEW_URL ?? '',
  /** Optional friend-referral offer, e.g. "₹200 off for you and your friend". Hidden until set. */
  referralOffer: import.meta.env.VITE_REFERRAL_OFFER ?? '',
};
