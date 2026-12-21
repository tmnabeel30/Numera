import { Router, Request, Response, NextFunction } from 'express';
import { env } from '../env';
import { getProduct, listProducts } from '../services/productService';

export const shareRoutes = Router();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Crawler-friendly share page: WhatsApp/Instagram read the OG tags, real
// visitors are bounced straight to the storefront product page.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

shareRoutes.get('/s/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Crawlers probe this public path with junk ids — answer 404, not a DB error.
    const product = UUID_RE.test(req.params.id) ? await getProduct(req.params.id) : null;
    if (!product) {
      res
        .status(404)
        .type('html')
        .send('<!doctype html><html><head><title>Not found</title></head><body><p>This item is no longer available.</p></body></html>');
      return;
    }

    const url = `${env.clientUrl}/p/${product.id}`;
    const title = escapeHtml(`${product.name} - ₹${Number(product.price).toLocaleString('en-IN')}`);
    const description = escapeHtml(
      (product.description ?? '').trim().slice(0, 160) ||
        'Lehengas, Pakistani suits & abayas from Batla House, Delhi. Free hand delivery, pay on delivery.',
    );
    const image = (product.image_urls ?? [])[0] || product.image_url || '';

    res.type('html').send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta property="og:type" content="product">
<meta property="og:site_name" content="Numera">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
${image ? `<meta property="og:image" content="${escapeHtml(image)}">\n` : ''}<meta property="og:url" content="${escapeHtml(url)}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${escapeHtml(url)}">
</head>
<body><a href="${escapeHtml(url)}">View ${title} at Numera</a></body>
</html>`);
  } catch (err) {
    next(err);
  }
});

shareRoutes.get('/sitemap.xml', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const products = (await listProducts()).filter((p) => p.listed !== false);
    const entries = [
      `<url><loc>${env.clientUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
      `<url><loc>${env.clientUrl}/policies</loc><changefreq>monthly</changefreq><priority>0.3</priority></url>`,
      // Category landing pages: the ones people search for ("abaya shop in Delhi" etc.).
      ...['lehengas', 'pakistani-suits', 'abayas', 'ghararas', 'sharara-suits', 'patiala-suits', 'palazzo-suits', 'churidar-suits', 'kameez', 'frocks', 'tops'].map(
        (slug) => `<url><loc>${env.clientUrl}/${slug}</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`,
      ),
      ...products.map((p) => {
        const lastmod = (p.created_at ?? '').slice(0, 10);
        return `<url><loc>${env.clientUrl}/p/${p.id}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
      }),
    ];
    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join('')}</urlset>`,
      );
  } catch (err) {
    next(err);
  }
});
