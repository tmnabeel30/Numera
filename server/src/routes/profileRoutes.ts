import { Router, Response, NextFunction } from 'express';
import { supabase } from '../supabase';
import { requireUser, UserRequest } from '../middleware/requireUser';
import { Profile } from '../types';

export const profileRoutes = Router();

// Customer — saved delivery details (filled from their last order)
profileRoutes.get(
  '/',
  requireUser,
  async (req: UserRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', req.userId!)
        .maybeSingle();
      if (error) throw error;
      res.json((data as Profile) ?? null);
    } catch (err) {
      next(err);
    }
  },
);
