/** Titles and descriptions of the fixed pages: used by the pages themselves and written into their HTML at build time. */
export const PAGES = {
  shop: {
    path: '/shop',
    title: 'Shop Pakistani Suits, Ghararas & Abayas Online | Numera, Delhi',
    description:
      'Shop every piece in store at Numera, Batla House: Pakistani suits, ghararas, shararas, abayas and more. Pay online or on delivery, with free delivery in Delhi.',
  },
  faq: {
    path: '/faq',
    title: 'Questions and answers: ordering, delivery, sizes, returns | Numera',
    description: 'How to order from Numera, how to pay, delivery times in Delhi, India and abroad, sizes and returns.',
  },
  about: {
    path: '/about',
    title: 'About Numera | Boutique in Batla House, Jamia Nagar, Delhi',
    description:
      'Numera is a boutique in Sultanate Plaza, Batla House, New Delhi, selling Pakistani suits, ghararas, lehengas and abayas in store and online.',
  },
  sizeGuide: {
    path: '/size-guide',
    title: 'Size guide: abayas and Pakistani suits | Numera, Delhi',
    description: 'How to choose your abaya size (52 to 60) and suit size (S to XXL), and how to measure yourself at home.',
  },
  track: {
    path: '/track',
    title: 'Track your order | Numera, Delhi',
    description: 'See where your Numera order is with your order number and mobile number. No account needed.',
  },
  policies: {
    path: '/policies',
    title: 'Returns, shipping & policies | Numera',
    description: 'Returns within 7 days, delivery times and costs, cancellation, payments, privacy and terms at Numera, Batla House, Delhi.',
  },
} as const;

export interface PageHead {
  title: string;
  description: string;
  url: string;
  image?: string;
}

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The built page with its own title, description, address and picture, for Google, WhatsApp and Instagram. */
export function withHead(html: string, head: PageHead): string {
  const set = (page: string, tag: RegExp, value: string) =>
    page.replace(tag, (_all, before: string, after: string) => before + esc(value) + after);
  let out = set(html, /(<title>)[\s\S]*?(<\/title>)/, head.title);
  out = set(out, /(<meta name="description" content=")[^"]*(")/, head.description);
  out = set(out, /(<link rel="canonical" href=")[^"]*(")/, head.url);
  out = set(out, /(<meta property="og:title" content=")[^"]*(")/, head.title);
  out = set(out, /(<meta property="og:description" content=")[^"]*(")/, head.description);
  out = set(out, /(<meta property="og:url" content=")[^"]*(")/, head.url);
  if (head.image) out = set(out, /(<meta property="og:image" content=")[^"]*(")/, head.image);
  return out;
}
