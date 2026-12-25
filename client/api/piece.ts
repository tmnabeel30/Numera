import { categoryLabel } from '../src/lib/catalog.js';
import { withHead } from '../src/lib/pages.js';
import { galleryOf, pieceDescription, pieceTitle, tidyName } from '../src/lib/product.js';
import { readProducts, SITE } from './_shop.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Starts loading the main photo before the page's code runs. Must match Photo.tsx and its sizes in Product.tsx. */
function preload(photo: string): string {
  const srcset = [384, 640, 1080].map((w) => `/_vercel/image?url=${encodeURIComponent(photo)}&amp;w=${w}&amp;q=75 ${w}w`);
  return `<link rel="preload" as="image" fetchpriority="high" imagesrcset="${srcset.join(', ')}" imagesizes="(min-width: 860px) 560px, 100vw">`;
}

/**
 * /p/:id — the normal website page, with this piece's own photo, name and price
 * already in it. WhatsApp, Instagram and Google read those; shoppers see the
 * piece without waiting for a second request.
 */
export async function GET(request: Request): Promise<Response> {
  const here = new URL(request.url);
  const id = here.searchParams.get('id') ?? '';
  const html = await fetch(new URL('/index.html', here.origin)).then((r) => {
    if (!r.ok) throw new Error(`index.html answered ${r.status}`);
    return r.text();
  });
  const send = (body: string, status: number, cache: string) =>
    new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache } });

  if (!UUID.test(id)) return send(html, 404, 'public, max-age=0, s-maxage=300');
  try {
    const [found] = await readProducts(`select=*&id=eq.${id}&limit=1`);
    if (!found) return send(html, 404, 'public, max-age=0, s-maxage=60');
    const p = { ...found, name: tidyName(found.name) };
    const photo = galleryOf(p)[0];
    const page = withHead(html, {
      title: pieceTitle(p, categoryLabel(p.category)),
      description: pieceDescription(p, categoryLabel(p.category)),
      url: `${SITE}/p/${p.id}`,
      image: photo ? `${SITE}/_vercel/image?url=${encodeURIComponent(photo)}&w=1080&q=75` : undefined,
    }).replace(
      '</head>',
      // "<" is escaped so a description can never close the script.
      () => `${photo ? preload(photo) : ''}<script>window.__piece=${JSON.stringify(p).replace(/</g, '\\u003c')}</script></head>`,
    );
    return send(page, 200, 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
  } catch (err) {
    // The page still loads the piece by itself.
    console.error('[piece]', (err as Error).message);
    return send(html, 200, 'no-store');
  }
}
