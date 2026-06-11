import { Request, Response, NextFunction } from 'express';
import { supabase } from '../supabase';

export interface UserRequest extends Request {
  userId?: string;
}

function bearerToken(req: Request): string {
  const header = req.headers.authorization ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : '';
}

/**
 * Verifies the caller is any signed-in customer (no owners check).
 * Used for account features: order history, saved details.
 */
export async function requireUser(req: UserRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = bearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Please log in' });
      return;
    }
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Session expired — please log in again' });
      return;
    }
    req.userId = data.user.id;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Like requireUser but never blocks: attaches userId when a valid session is
 * present, stays silent otherwise. Used at checkout so guests can still order.
 */
export async function optionalUser(req: UserRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = bearerToken(req);
    if (token) {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data.user) req.userId = data.user.id;
    }
  } catch {
    /* a broken token never blocks a guest order */
  }
  next();
}
