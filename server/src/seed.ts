import { supabase } from './supabase';
import { ProductInput } from './types';

const FAKE_PRODUCTS: ProductInput[] = [
  // ── Suits ────────────────────────────────────────────────
  {
    name: 'Royal Midnight Velvet Suit',
    price: 12500,
    original_price: 15000,
    category: 'suit',
    description:
      'Luxurious midnight-blue velvet three-piece suit with hand-embroidered gold thread work on the collar and cuffs. Perfect for formal evening occasions.',
    image_url: 'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?w=800',
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800',
    ],
    sizes: ['38', '40', '42', '44', '46'],
    sold_out_sizes: [],
    featured: true,
    sold_out: false,
  },
  {
    name: 'Ivory Embroidered Sherwani',
    price: 18000,
    original_price: null,
    category: 'suit',
    description:
      'Classic ivory sherwani with intricate zardozi embroidery. Includes matching churidar and dupatta. Ideal for weddings and festive celebrations.',
    image_url: 'https://images.unsplash.com/photo-1593030761757-71fae45fa0e7?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1593030761757-71fae45fa0e7?w=800',
    ],
    sizes: ['40', '42', '44'],
    sold_out_sizes: [],
    featured: true,
    sold_out: false,
  },
  {
    name: 'Charcoal Linen Summer Suit',
    price: 8500,
    original_price: 10000,
    category: 'suit',
    description:
      'Breathable charcoal linen suit tailored for warm-weather elegance. Lightweight fabric with a modern slim-fit cut.',
    image_url: 'https://images.unsplash.com/photo-1617137968427-85924c800a22?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1617137968427-85924c800a22?w=800',
    ],
    sizes: ['38', '40', '42', '44', '46', '48'],
    sold_out_sizes: ['48'],
    featured: false,
    sold_out: false,
  },
  {
    name: 'Emerald Green Brocade Suit',
    price: 14500,
    original_price: null,
    category: 'suit',
    description:
      'Stunning emerald-green brocade suit with gold woven patterns. A bold statement piece for gala nights and formal events.',
    image_url: 'https://images.unsplash.com/photo-1620012253295-c15cc3e65df4?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1620012253295-c15cc3e65df4?w=800',
    ],
    sizes: ['40', '42', '44'],
    sold_out_sizes: [],
    featured: false,
    sold_out: false,
  },
  {
    name: 'Pearl White Wedding Suit',
    price: 22000,
    original_price: 25000,
    category: 'suit',
    description:
      'Premium pearl-white wedding suit with hand-stitched pearl detailing and satin lapels. Comes with vest and pocket square.',
    image_url: 'https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?w=800',
    ],
    sizes: ['38', '40', '42', '44'],
    sold_out_sizes: [],
    featured: true,
    sold_out: false,
  },

  // ── Abayas ───────────────────────────────────────────────
  {
    name: 'Noir Silk Embellished Abaya',
    price: 9500,
    original_price: 12000,
    category: 'abaya',
    description:
      'Flowing black silk abaya adorned with crystal and bead embellishments along the front opening and sleeves. Timeless sophistication.',
    image_url: 'https://images.unsplash.com/photo-1590073242678-70ee3fc28e8e?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1590073242678-70ee3fc28e8e?w=800',
    ],
    sizes: ['52', '54', '56', '58'],
    sold_out_sizes: [],
    featured: true,
    sold_out: false,
  },
  {
    name: 'Dusty Rose Open-Front Abaya',
    price: 7800,
    original_price: null,
    category: 'abaya',
    description:
      'Elegant dusty rose open-front abaya in premium crepe fabric. Features delicate lace trim and matching belt for a cinched silhouette.',
    image_url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?w=800',
    ],
    sizes: ['52', '54', '56'],
    sold_out_sizes: [],
    featured: false,
    sold_out: false,
  },
  {
    name: 'Sapphire Blue Kimono Abaya',
    price: 8200,
    original_price: 9500,
    category: 'abaya',
    description:
      'Modern sapphire-blue kimono-style abaya with wide sleeves and contrasting gold piping. A contemporary twist on classic elegance.',
    image_url: 'https://images.unsplash.com/photo-1583391733981-8b530e5d1ac7?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1583391733981-8b530e5d1ac7?w=800',
    ],
    sizes: ['52', '54', '56', '58'],
    sold_out_sizes: ['58'],
    featured: true,
    sold_out: false,
  },
  {
    name: 'Forest Green Linen Abaya',
    price: 6500,
    original_price: null,
    category: 'abaya',
    description:
      'Casual-chic forest-green linen abaya perfect for everyday wear. Relaxed fit with side pockets and subtle topstitching.',
    image_url: 'https://images.unsplash.com/photo-1585914924626-15adac1e6402?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1585914924626-15adac1e6402?w=800',
    ],
    sizes: ['Unstitched'],
    sold_out_sizes: [],
    featured: false,
    sold_out: false,
  },
  {
    name: 'Champagne Gold Evening Abaya',
    price: 15000,
    original_price: 18000,
    category: 'abaya',
    description:
      'Show-stopping champagne-gold evening abaya with intricate sequin embroidery. Includes a matching sheila and inner dress.',
    image_url: 'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1596755094514-f87e34085b2c?w=800',
    ],
    sizes: ['52', '54', '56'],
    sold_out_sizes: [],
    featured: true,
    sold_out: false,
  },
  {
    name: 'Onyx Butterfly Sleeve Abaya',
    price: 11000,
    original_price: null,
    category: 'abaya',
    description:
      'Dramatic onyx-black butterfly-sleeve abaya with metallic thread embroidery on the bodice. A showpiece for special occasions.',
    image_url: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800',
    image_urls: [
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=800',
    ],
    sizes: ['52', '54', '56', '58', '60'],
    sold_out_sizes: [],
    featured: false,
    sold_out: true,
  },
];

export async function seedProducts(): Promise<{ inserted: number; skipped: boolean }> {
  // Check if products already exist — don't double-seed.
  const { count, error: countErr } = await supabase
    .from('products')
    .select('*', { count: 'exact', head: true });
  if (countErr) throw countErr;

  if ((count ?? 0) > 0) {
    return { inserted: 0, skipped: true };
  }

  const { data, error } = await supabase.from('products').insert(FAKE_PRODUCTS).select();
  if (error) throw error;

  return { inserted: data?.length ?? 0, skipped: false };
}
