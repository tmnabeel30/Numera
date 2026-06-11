import { Router } from 'express';
import * as controller from '../controllers/productController';
import { requireOwner } from '../middleware/requireOwner';

export const productRoutes = Router();

// Public — customers browse the catalog
productRoutes.get('/', controller.list);
productRoutes.get('/:id', controller.getOne);

// Owner-only — managed from the Shop Portal
productRoutes.post('/reorder', requireOwner, controller.reorder);
productRoutes.post('/', requireOwner, controller.create);
productRoutes.patch('/:id', requireOwner, controller.update);
productRoutes.delete('/:id', requireOwner, controller.remove);
