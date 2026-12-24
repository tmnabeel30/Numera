import { Request, Response, NextFunction } from 'express';
import * as service from '../services/reviewService';
import { httpError } from '../middleware/errorHandler';

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rating = Number(req.body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw httpError(400, 'Please pick 1 to 5 stars.');
    const product_id = typeof req.body?.product_id === 'string' ? req.body.product_id : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 1000) : '';
    await service.addReview(req.params.id, { product_id, rating, body });
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function list(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await service.listReviews());
  } catch (err) {
    next(err);
  }
}

export async function setStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status = req.body?.status as service.ReviewStatus;
    if (!service.REVIEW_STATUSES.includes(status)) throw httpError(400, 'Unknown review status');
    res.json(await service.setReviewStatus(req.params.id, status));
  } catch (err) {
    next(err);
  }
}
