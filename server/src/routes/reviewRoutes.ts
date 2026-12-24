import { Router } from 'express';
import * as controller from '../controllers/reviewController';
import { requireOwner } from '../middleware/requireOwner';

/** Owner-only: read every review, publish or hide it. The website reads published ones from the database. */
export const reviewRoutes = Router();
reviewRoutes.get('/', requireOwner, controller.list);
reviewRoutes.patch('/:id', requireOwner, controller.setStatus);
