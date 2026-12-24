import { shownTypes } from '../src/lib/catalog.js';
import { PAGES } from '../src/lib/pages.js';
import { galleryOf } from '../src/lib/product.js';
import { readProducts, SITE } from './_shop.js';

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** /sitemap.xml — every page worth finding, for Google. */
export async function GET(): Promise<Response> {
  try {
    const products = await readProducts('select=*&order=sort_order.asc');
    const pages = ['/', ...shownTypes(products).map((c) => `/${c.slug}`), ...Object.values(PAGES).map((p) => p.path)];
    const urls = [
      ...pages.map((path) => `<url><loc>${SITE}${path}</loc></url>`),
      ...products.map((p) => {
        const photos = galleryOf(p).map((u) => `<image:image><image:loc>${esc(u)}</image:loc></image:image>`);
        return `<url><loc>${SITE}/p/${p.id}</loc>${photos.join('')}</url>`;
      }),
    ];
    return new Response(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${urls.join('')}</urlset>`,
      { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400' } },
    );
  } catch (err) {
    // Google keeps its last copy and tries again later.
    console.error('[sitemap]', (err as Error).message);
    return new Response('Try again soon', { status: 503, headers: { 'Retry-After': '600' } });
  }
}
