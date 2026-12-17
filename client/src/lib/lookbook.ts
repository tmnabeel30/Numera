import { Category } from '../types';

/**
 * Lookbook: styling-inspiration photos (illustrative, made for Numera).
 * They are not product listings: each one links to WhatsApp so the shop can show
 * the real pieces it has that match the look.
 */
export interface Look {
  src: string;
  title: string;
  note: string;
  category: Category | null;
  wide?: boolean;
}

export const LOOKS: Look[] = [
  { src: '/lookbook/lehenga-bridal-maroon.webp', title: 'Maroon bridal lehenga', note: 'Zardozi and zari, for the nikah or the rukhsati', category: 'lehenga' },
  { src: '/lookbook/suit-ivory-organza.webp', title: 'Ivory organza sharara suit', note: 'Pearl and thread work, for nikah guests', category: 'suit' },
  { src: '/lookbook/abaya-black-nida.webp', title: 'Black nida abaya', note: 'Tonal embroidered sleeves, for every day', category: 'abaya' },
  { src: '/lookbook/lehenga-mehendi-mint.webp', title: 'Mint and peach mehendi lehenga', note: 'Mirror work and gota patti', category: 'lehenga' },
  { src: '/lookbook/suit-emerald-velvet.webp', title: 'Emerald velvet suit', note: 'Antique gold embroidery, for winter weddings', category: 'suit' },
  { src: '/lookbook/abaya-navy-eid.webp', title: 'Navy kaftan abaya', note: 'Gold thread detailing, for Eid', category: 'abaya' },
  { src: '/lookbook/lehenga-red-festive.webp', title: 'Red festive lehenga', note: 'Sequin border with a full flare', category: 'lehenga' },
  { src: '/lookbook/suit-blush-lawn.webp', title: 'Blush lawn suit', note: 'Light and easy, for summer', category: 'suit' },
  { src: '/lookbook/abaya-mocha-open.webp', title: 'Mocha open abaya', note: 'Layered over cream, for work and college', category: 'abaya' },
  { src: '/lookbook/eid-rooftop.webp', title: 'Eid on the rooftop', note: 'Mustard and teal suits with gota and silver work', category: 'suit' },
  { src: '/lookbook/zardozi-detail.webp', title: 'The handwork up close', note: 'Ask us for a close-up of any piece on a video call', category: null },
];

/** Photo for each "shop by occasion" tile when the shop has not photographed a piece yet. */
export const CATEGORY_ART: Partial<Record<Category, string>> = {
  lehenga: '/lookbook/lehenga-bridal-maroon.webp',
  suit: '/lookbook/suit-emerald-velvet.webp',
  abaya: '/lookbook/abaya-black-nida.webp',
};

export const HERO_ART = '/lookbook/lehenga-red-festive.webp';

export const lookMsg = (look: Look) =>
  `Assalamu alaikum Numera! I saw the "${look.title}" look on your website. Do you have something like it? Please share photos and prices.`;
