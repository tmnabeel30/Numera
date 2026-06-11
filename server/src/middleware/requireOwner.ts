import { Request, Response, NextFunction } from 'express';
import { supabase } from '../supabase';

export interface AuthedRequest extends Request {
  ownerId?: string;
}

/**
 * Verifies the caller's Supabase access token and confirms they are listed in the
 * `owners` table. The token comes from the browser's Supabase session
 * (Authorization: Bearer <jwt>). This is the server's security boundary — the
 * service-role client below it has no RLS.
 */
export async function requireOwner(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Invalid or expired session' });
      return;
    }

    const { data: owner } = await supabase
      .from('owners')
      .select('user_id')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (!owner) {
      res.status(403).json({ error: 'Not authorized' });
      return;
    }

    req.ownerId = data.user.id;
    next();
  } catch (err) {
    next(err);
  }
}
