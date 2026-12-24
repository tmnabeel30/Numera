import { useEffect, useState } from 'react';
import { Review } from '../types';
import { readTable } from './productFeed';

const FIELDS = 'select=id,created_at,product_id,name,rating,body';

/** Published reviews: one piece's, or the latest across the shop. No reviews (or no answer) shows nothing. */
export function useReviews(productId?: string, limit = 50): Review[] {
  const [reviews, setReviews] = useState<Review[]>([]);
  useEffect(() => {
    let live = true;
    const which = productId ? `&product_id=eq.${encodeURIComponent(productId)}` : '&body=neq.';
    readTable<Review>('reviews', `${FIELDS}&status=eq.published${which}&order=created_at.desc&limit=${limit}`)
      .then((rows) => live && setReviews(rows))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [productId, limit]);
  return reviews;
}

export const averageOf = (reviews: Review[]) =>
  Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10;
