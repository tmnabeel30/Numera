import { Product } from '../types';
import { categoryInfo } from './catalog';
import { allSizesOut, galleryOf, sizeOut, sizesOf } from './product';
import { parseSpecs } from './specs';

export type Sort = 'recommended' | 'new' | 'price-asc' | 'price-desc';

export const SORTS: { key: Sort; label: string }[] = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'new', label: 'Newest first' },
  { key: 'price-asc', label: 'Price: low to high' },
  { key: 'price-desc', label: 'Price: high to low' },
];

export const PRICES = [
  { key: 'under-2000', label: 'Under ₹2,000', min: 0, max: 2000 },
  { key: '2000-3000', label: '₹2,000 to ₹2,999', min: 2000, max: 3000 },
  { key: '3000-4000', label: '₹3,000 to ₹3,999', min: 3000, max: 4000 },
  { key: '4000-6000', label: '₹4,000 to ₹5,999', min: 4000, max: 6000 },
  { key: 'above-6000', label: '₹6,000 and above', min: 6000, max: Infinity },
];

/** Colour families, matched on the piece's name and its "Colour:" line. */
export const COLOURS: { key: string; label: string; dot: string; words: string[] }[] = [
  { key: 'black', label: 'Black', dot: '#1b1a19', words: ['black'] },
  { key: 'white', label: 'White & ivory', dot: '#f3ecdd', words: ['white', 'ivory', 'cream', 'off-white'] },
  { key: 'beige', label: 'Beige & brown', dot: '#c8a882', words: ['beige', 'champagne', 'mocha', 'brown', 'camel', 'nude', 'fawn'] },
  { key: 'grey', label: 'Grey', dot: '#9a9792', words: ['grey', 'gray', 'charcoal'] },
  { key: 'red', label: 'Red & maroon', dot: '#8e2230', words: ['red', 'maroon', 'burgundy', 'wine', 'rust'] },
  { key: 'pink', label: 'Pink', dot: '#d9608f', words: ['pink', 'rani', 'rose', 'magenta', 'peach', 'fuchsia'] },
  { key: 'yellow', label: 'Yellow & orange', dot: '#d9a21b', words: ['yellow', 'mustard', 'orange', 'butter'] },
  { key: 'green', label: 'Green', dot: '#4f7d4a', words: ['green', 'pista', 'mint', 'emerald', 'olive', 'bottle'] },
  { key: 'blue', label: 'Blue & teal', dot: '#27517f', words: ['blue', 'navy', 'teal', 'turquoise', 'firozi'] },
  { key: 'purple', label: 'Purple', dot: '#6d4a86', words: ['purple', 'lilac', 'lavender', 'mauve', 'plum'] },
];

export function coloursOf(p: Product): string[] {
  const line = parseSpecs(p.description).rows.find((r) => /^colou?r$/i.test(r.label))?.value ?? '';
  const words = new Set(`${p.name} ${line}`.toLowerCase().split(/[^a-z-]+/));
  return COLOURS.filter((c) => c.words.some((w) => words.has(w))).map((c) => c.key);
}

const isOut = (p: Product) => p.sold_out || allSizesOut(p);

/** Every word must appear somewhere; a plural finds the singular ("abayas" finds "abaya"). */
export function matchesSearch(p: Product, q: string): boolean {
  const cat = categoryInfo(p.category);
  const text = `${p.name} ${p.description ?? ''} ${cat?.label ?? ''} ${cat?.occasion ?? ''}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.includes(w) || (w.length > 3 && w.endsWith('s') && text.includes(w.slice(0, -1))));
}

export interface Filters {
  q: string;
  price: string;
  size: string;
  colour: string;
  inStock: boolean;
  sort: Sort;
}

export function applyFilters(products: Product[], f: Filters): Product[] {
  const band = PRICES.find((b) => b.key === f.price);
  const list = products.filter(
    (p) =>
      (!f.q || matchesSearch(p, f.q)) &&
      (!band || (Number(p.price) >= band.min && Number(p.price) < band.max)) &&
      (!f.size || (sizesOf(p).includes(f.size) && !sizeOut(p, f.size))) &&
      (!f.colour || coloursOf(p).includes(f.colour)) &&
      (!f.inStock || !isOut(p)),
  );
  return sortProducts(list, f.sort);
}

export function sortProducts(list: Product[], sort: Sort): Product[] {
  const by: Record<Sort, (a: Product, b: Product) => number> = {
    // Pieces you can order and see come first; the shop's own order holds within each group.
    recommended: (a, b) => rank(a) - rank(b),
    new: (a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''),
    'price-asc': (a, b) => Number(a.price) - Number(b.price),
    'price-desc': (a, b) => Number(b.price) - Number(a.price),
  };
  return [...list].sort(by[sort]);
}

function rank(p: Product): number {
  return (isOut(p) ? 4 : 0) + (galleryOf(p).length === 0 ? 2 : 0) + (p.featured ? 0 : 1);
}

/** Pieces to suggest beside this one: same type first, only ones that can be ordered and seen. */
export function relatedTo(p: Product, all: Product[], n = 4): Product[] {
  const colours = coloursOf(p);
  const score = (o: Product) =>
    (o.category === p.category ? 10 : 0) +
    (coloursOf(o).some((c) => colours.includes(c)) ? 3 : 0) -
    Math.min(5, Math.abs(Number(o.price) - Number(p.price)) / 1000);
  return all
    .filter((o) => o.id !== p.id && !isOut(o) && galleryOf(o).length > 0)
    .sort((a, b) => score(b) - score(a))
    .slice(0, n);
}
