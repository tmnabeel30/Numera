import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as controller from '../controllers/orderController';
import { requireOwner } from '../middleware/requireOwner';
import { requireUser, optionalUser } from '../middleware/requireUser';
import { orderRateLimit, duplicateOrderGuard } from '../middleware/orderGuards';

export const orderRoutes = Router();

/** Payment retries, status checks and return requests — generous, but not unlimited. */
const actionRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts - please wait a few minutes and try again.' },
});

// Public — customers place orders from the storefront checkout.
// Logged-in customers get the order linked to their account.
orderRoutes.post('/', orderRateLimit, duplicateOrderGuard, optionalUser, controller.create);
orderRoutes.get('/payment-config', controller.paymentConfig);

// Customer — own order history
orderRoutes.get('/mine', requireUser, controller.mine);

// Owner-only — managed from the Shop Portal
orderRoutes.post('/manual', requireOwner, controller.createManual);
orderRoutes.get('/', requireOwner, controller.list);
orderRoutes.patch('/:id', requireOwner, controller.updateStatus);
orderRoutes.post('/:id/return/decision', requireOwner, controller.decideReturn);
orderRoutes.post('/:id/refund', requireOwner, controller.refund);

// Anyone holding the order link (the id is an unguessable UUID).
orderRoutes.get('/:id/status', actionRateLimit, controller.status);
orderRoutes.post('/:id/pay', actionRateLimit, controller.pay);
orderRoutes.post('/:id/verify', actionRateLimit, controller.verify);
orderRoutes.post('/:id/cod', actionRateLimit, controller.cod);
// Logged-in owner of the order, or a guest who knows the order's phone number.
orderRoutes.post('/:id/return', actionRateLimit, optionalUser, controller.requestReturn);
