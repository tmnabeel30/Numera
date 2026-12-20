import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';

/** Caps how many orders one network can place — bots, not browsing. */
export const orderRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many orders from this network - please try again in a few minutes.' },
});

const DUPLICATE_WINDOW_MS = 5 * 60 * 1000;
const recentOrders = new Map<string, number>();

/** Same fingerprint as the checkout: phone normalized to 10 digits + sorted items. */
function fingerprint(body: Record<string, unknown>): string | null {
  const digits = String(body.phone ?? '').replace(/[^\d]/g, '');
  const phone = digits.replace(/^(91|0)(?=\d{10}$)/, '');
  if (!phone || !Array.isArray(body.items) || body.items.length === 0) return null;

  const items = (body.items as Record<string, unknown>[])
    .map((i) => ({
      product_id: typeof i.product_id === 'string' ? i.product_id : '',
      size: typeof i.size === 'string' ? i.size : '',
      qty: Number(i.qty),
    }))
    .sort((a, b) => (a.product_id + a.size).localeCompare(b.product_id + b.size));

  return `${phone}:${JSON.stringify(items)}`;
}

/**
 * Catches accidental double-submits (double taps, refresh-and-resend) by
 * remembering recent phone+items fingerprints. Malformed bodies pass through —
 * validation rejects those with a proper message.
 */
export function duplicateOrderGuard(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  for (const [key, seenAt] of recentOrders) {
    if (now - seenAt > DUPLICATE_WINDOW_MS) recentOrders.delete(key);
  }

  // Online orders retry payment on the same order instead of re-submitting.
  const key = req.body?.payment_method === 'online' ? null : fingerprint(req.body ?? {});
  if (!key) {
    next();
    return;
  }

  if (recentOrders.has(key)) {
    res.status(409).json({
      error: 'Looks like this order was just placed - we already have it. We will call you to confirm.',
    });
    return;
  }

  // Record the fingerprint only once the order actually exists (201) —
  // a failed attempt must not block the customer's retry.
  res.on('finish', () => {
    if (res.statusCode === 201) recentOrders.set(key, Date.now());
  });
  next();
}
