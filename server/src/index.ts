import express from 'express';
import cors from 'cors';
import { env } from './env';
import { productRoutes } from './routes/productRoutes';
import { orderRoutes } from './routes/orderRoutes';
import { profileRoutes } from './routes/profileRoutes';
import { uploadRoutes } from './routes/uploadRoutes';
import { pushRoutes } from './routes/pushRoutes';
import { reviewRoutes } from './routes/reviewRoutes';
import { shareRoutes } from './routes/shareRoutes';
import { studioRoutes } from './routes/studioRoutes';
import { errorHandler } from './middleware/errorHandler';
import { seedProducts } from './seed';
import { requireOwner } from './middleware/requireOwner';
import { webhook } from './controllers/orderController';
import { shrinkOversizedProductPhotos } from './services/imageMaintenance';
import { restoreLegacyOriginals } from './services/legacyOriginals';

const app = express();

// One reverse-proxy hop (Render/Railway/Fly) so req.ip — and with it the
// order rate limit — sees the real client address, not the proxy's.
app.set('trust proxy', 1);

// The configured origins (comma-separated in CORS_ORIGIN), plus any localhost port
// so local dev never trips CORS.
const allowedOrigins = env.corsOrigin
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);
app.use(
  cors({
    origin: (origin, cb) =>
      cb(null, !origin || allowedOrigins.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin)),
  }),
);
// Razorpay webhook needs the raw bytes to check its signature, so it sits before express.json().
app.post('/api/payments/razorpay/webhook', express.raw({ type: '*/*', limit: '1mb' }), webhook);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'numera-api' });
});

// Seed demo listings (skips if data exists). Owner-only: on an empty shop an
// open endpoint would let anyone fill the storefront with demo products.
app.post('/api/seed', requireOwner, async (_req, res, next) => {
  try {
    const result = await seedProducts();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/studio', studioRoutes);

// App-level: /s/:id share pages live at the root.
app.use(shareRoutes);

app.use(errorHandler);

app.listen(env.port, () => {
  // Background tidy-up once the server is up: web-sized copies of any oversized photos.
  setTimeout(() => {
    restoreLegacyOriginals()
      .catch((e) =>
        // eslint-disable-next-line no-console
        console.warn('Original restore skipped:', (e as Error).message),
      )
      .then(() => shrinkOversizedProductPhotos())
      .catch((e) =>
        // eslint-disable-next-line no-console
        console.warn('Photo shrink skipped:', (e as Error).message),
      );
  }, 20_000);
  // eslint-disable-next-line no-console
  console.log(`Numera API listening on http://localhost:${env.port}`);
});
