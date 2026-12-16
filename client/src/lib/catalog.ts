import { Category } from '../types';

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
}

export const CATEGORIES: CategoryInfo[] = [
  {
    key: 'lehenga',
    label: 'Lehenga',
    plural: 'Lehengas',
    slug: 'lehengas',
    occasion: 'Shaadi & Walima',
    title: 'Bridal & Party Lehengas in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Bridal, walima and party-wear lehengas from Numera, Batla House, Delhi. See the price online, ask for a live video call on WhatsApp, and pay on delivery. Free hand delivery anywhere in Delhi.',
    heading: 'Lehengas for the shaadi season',
    blurb: 'Bridal, walima, mehndi and sangeet looks. Ask for a live video call to see the work up close.',
  },
  {
    key: 'suit',
    label: 'Pakistani Suit',
    plural: 'Pakistani Suits',
    slug: 'pakistani-suits',
    occasion: 'Eid, Party & Everyday',
    title: 'Pakistani Suits in Delhi | Batla House, Jamia Nagar | Numera',
    description:
      'Pakistani suits from Numera, Batla House, Delhi: chiffon, lawn, organza and festive. Stitched and unstitched. Pay on delivery, with free hand delivery across Delhi.',
    heading: 'Pakistani suits',
    blurb: 'Chiffon, lawn, organza and festive pieces. Stitched and unstitched.',
  },
  {
    key: 'abaya',
    label: 'Abaya',
    plural: 'Abayas',
    slug: 'abayas',
    occasion: 'Ramadan & Eid',
    title: 'Abayas in Delhi | Dubai-style & Everyday Abayas, Batla House | Numera',
    description:
      'Abayas from Numera, Batla House, Jamia Nagar, Delhi: Dubai-style, kimono, open-front and everyday. Sizes 52–60. Pay on delivery, with free hand delivery across Delhi.',
    heading: 'Abayas',
    blurb: 'Everyday, Dubai-style, kimono and occasion abayas, in sizes 52 to 60.',
  },
];

export const HOME_TITLE = 'Numera | Lehengas, Pakistani Suits & Abayas in Batla House, Delhi';
export const HOME_DESCRIPTION =
  'Numera is a boutique in Batla House, Jamia Nagar, New Delhi selling bridal lehengas, Pakistani suits and abayas. Browse online, see pieces on a WhatsApp video call, and pay on delivery. Free hand delivery across Delhi.';

export const categoryBySlug = (slug?: string) => CATEGORIES.find((c) => c.slug === slug);
export const categoryInfo = (key: string) => CATEGORIES.find((c) => c.key === key);
export const categoryLabel = (key: string) => categoryInfo(key)?.label ?? 'Pakistani Suit';
