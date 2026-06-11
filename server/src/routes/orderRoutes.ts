import { Router } from 'express';
import * as controller from '../controllers/orderController';
import { requireOwner } from '../middleware/requireOwner';
import { requireUser, optionalUser } from '../middleware/requireUser';
import { orderRateLimit, duplicateOrderGuard } from '../middleware/orderGuards';

export const orderRoutes = Router();

// Public — customers place orders from the storefront checkout.
// Logged-in customers get the order linked to their account.
orderRoutes.post('/', orderRateLimit, duplicateOrderGuard, optionalUser, controller.create);

// Customer — own order history
orderRoutes.get('/mine', requireUser, controller.mine);

// Owner-only — managed from the Shop Portal
orderRoutes.post('/manual', requireOwner, controller.createManual);
orderRoutes.get('/', requireOwner, controller.list);
orderRoutes.patch('/:id', requireOwner, controller.updateStatus);
