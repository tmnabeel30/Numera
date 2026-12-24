import type { Category, Product } from '../types';

/**
 * Everything the storefront knows about a category: its label, its own
 * landing page (so Google and Instagram links can point straight at it),
 * and the search-friendly title/description for that page.
 */
export interface CategoryInfo {
  key: Category;
  label: string;
  plural: string;
  slug: string;
  occasion: string;
  title: string;
  description: string;
  heading: string;
  blurb: string;
  /** Always shown on the home page; the others appear once they have pieces. */
  main?: boolean;
}

export const CATEGORIES: CategoryInfo[] = [
  {
    key: 'lehenga',
    main: true,
    label: 'Lehenga',
    plural: 'Lehengas',
    slug: 'lehengas',
    occasion: 'Shaadi & Walima',
    title: 'Bridal & Party Lehengas in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Bridal, walima and party-wear lehengas from Numera, Batla House, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Lehengas for the shaadi season',
    blurb: 'Bridal, walima, mehndi and sangeet looks. Ask for a live video call to see the work up close.',
  },
  {
    key: 'suit',
    main: true,
    label: 'Pakistani Suit',
    plural: 'Pakistani Suits',
    slug: 'pakistani-suits',
    occasion: 'Eid, Party & Everyday',
    title: 'Pakistani Suits in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Pakistani suits from Numera, Batla House, Delhi: chiffon, lawn, organza and festive. Stitched and unstitched. Pay online or on delivery, with free hand delivery across Delhi.',
    heading: 'Pakistani suits',
    blurb: 'Chiffon, lawn, organza and festive pieces. Stitched and unstitched.',
  },
  {
    key: 'abaya',
    main: true,
    label: 'Abaya',
    plural: 'Abayas',
    slug: 'abayas',
    occasion: 'Ramadan & Eid',
    title: 'Abayas in Delhi | Dubai-style & Everyday Abayas, Batla House | Numera',
    description:
      'Abayas from Numera, Batla House, Jamia Nagar, Delhi: Dubai-style, kimono, open-front and everyday. Sizes 52–60. Pay online or on delivery, with free hand delivery across Delhi.',
    heading: 'Abayas',
    blurb: 'Everyday, Dubai-style, kimono and occasion abayas, in sizes 52 to 60.',
  },
  {
    key: 'gharara',
    label: 'Gharara Suit',
    plural: 'Gharara Suits',
    slug: 'ghararas',
    occasion: 'Walima, Mehndi & Eid',
    title: 'Gharara Suits in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Gharara suits from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Gharara suits',
    blurb: 'Flared ghararas with the kameez and dupatta, for mehndi, walima and Eid.',
  },
  {
    key: 'sharara',
    label: 'Sharara Suit',
    plural: 'Sharara Suits',
    slug: 'sharara-suits',
    occasion: 'Mehndi, Walima & Eid',
    title: 'Sharara Suits in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Sharara suits from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Sharara suits',
    blurb: 'Wide, floor-length shararas with the kameez and dupatta, for mehndi, walima and Eid.',
  },
  {
    key: 'patiala',
    label: 'Patiala Suit',
    plural: 'Patiala Suits',
    slug: 'patiala-suits',
    occasion: 'Festive & Everyday',
    title: 'Patiala Suits in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Patiala suits from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Patiala suits',
    blurb: 'Pleated Patiala salwar suits, festive and everyday.',
  },
  {
    key: 'palazzo',
    label: 'Palazzo Suit',
    plural: 'Palazzo Suits',
    slug: 'palazzo-suits',
    occasion: 'Party & Everyday',
    title: 'Palazzo Suits in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Palazzo suits from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Palazzo suits',
    blurb: 'Kameez with wide palazzo trousers, easy and elegant.',
  },
  {
    key: 'churidar',
    label: 'Churidar Suit',
    plural: 'Churidar Suits',
    slug: 'churidar-suits',
    occasion: 'Party & Festive',
    title: 'Churidar Suits in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Churidar and anarkali suits from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Churidar suits',
    blurb: 'Churidar and anarkali sets for parties and festivals.',
  },
  {
    key: 'kameez',
    label: 'Kameez',
    plural: 'Kameez',
    slug: 'kameez',
    occasion: 'Everyday & Office',
    title: 'Kameez in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Kameez and long kurtas from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Kameez',
    blurb: 'Long kameez and kurtas to pair with your own bottoms.',
  },
  {
    key: 'frock',
    label: 'Frock',
    plural: 'Frocks',
    slug: 'frocks',
    occasion: 'Party & Eid',
    title: 'Frocks in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Pakistani frocks and long dresses from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Frocks',
    blurb: 'Flared frocks and long dresses for parties and Eid.',
  },
  {
    key: 'top',
    label: 'Top',
    plural: 'Tops',
    slug: 'tops',
    occasion: 'Everyday & College',
    title: 'Tops in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Ethnic tops and short kurtis from Numera, Batla House, Jamia Nagar, Delhi. See the price online, ask for a live video call on WhatsApp, and pay online or on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Tops',
    blurb: 'Short kurtis and ethnic tops for everyday and college.',
  },
];

export const HOME_TITLE = 'Numera | Lehengas, Pakistani Suits & Abayas in Batla House, Delhi';
export const HOME_DESCRIPTION =
  'Numera is a boutique in Batla House, Jamia Nagar, New Delhi selling bridal lehengas, Pakistani suits and abayas. Browse online, see pieces on a WhatsApp video call, and pay online or on delivery. Free hand delivery across Delhi.';

export const categoryBySlug = (slug?: string) => CATEGORIES.find((c) => c.slug === slug);
export const categoryInfo = (key: string) => CATEGORIES.find((c) => c.key === key);
export const categoryLabel = (key: string) => categoryInfo(key)?.label ?? 'Pakistani Suit';

/** Types to offer: the main three always, the others once they have a piece. Types with stock come first. */
export function shownTypes(products: Product[]): CategoryInfo[] {
  const has = (c: CategoryInfo) => products.some((p) => p.category === c.key);
  const inStock = (c: CategoryInfo) => products.some((p) => p.category === c.key && !p.sold_out);
  return CATEGORIES.filter((c) => c.main || has(c)).sort((a, b) => Number(inStock(b)) - Number(inStock(a)));
}
