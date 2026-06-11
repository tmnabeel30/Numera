import { Router, Response, NextFunction } from 'express';
import { env } from '../env';
import { httpError } from '../middleware/errorHandler';
import { requireOwner, AuthedRequest } from '../middleware/requireOwner';
import * as push from '../services/pushService';

export const pushRoutes = Router();

// Public — the portal needs the key before it can subscribe; null means
// push is not (fully) configured and the UI should hide the option.
pushRoutes.get('/key', (_req, res) => {
  res.json({ key: push.isPushEnabled ? env.vapidPublicKey : null });
});

// Owner-only — each device the owner enables alerts on registers here.
pushRoutes.post(
  '/subscribe',
  requireOwner,
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (typeof body.endpoint !== 'string' || !body.endpoint)
        throw httpError(400, 'Invalid subscription: endpoint is required');
      if (typeof body.keys !== 'object' || body.keys === null)
        throw httpError(400, 'Invalid subscription: keys are required');
      await push.saveSubscription(body);
      res.status(201).json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

pushRoutes.delete(
  '/subscribe',
  requireOwner,
  async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
      if (!endpoint) throw httpError(400, 'endpoint is required');
      await push.removeSubscription(endpoint);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);
