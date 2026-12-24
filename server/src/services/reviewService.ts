import { supabase } from '../supabase';
import { httpError } from '../middleware/errorHandler';
import { getOrder } from './orderService';
import { notifyOwner } from './pushService';

export type ReviewStatus = 'pending' | 'published' | 'hidden';
export const REVIEW_STATUSES: ReviewStatus[] = ['pending', 'published', 'hidden'];

export interface Review {
  id: string;
  created_at: string;
  order_id: string;
  product_id: string;
  name: string;
  rating: number;
  body: string;
  status: ReviewStatus;
}

/** Pieces of this order that already have a review. Never blocks the order page. */
export async function reviewedPieces(orderId: string): Promise<string[]> {
  const { data, error } = await supabase.from('reviews').select('product_id').eq('order_id', orderId);
  if (error) {
    console.warn('Could not read reviews:', error.message);
    return [];
  }
  return (data ?? []).map((r) => r.product_id as string);
}

/** Only someone holding a delivered order can review, once per piece in it. */
export async function addReview(
  orderId: string,
  input: { product_id: string; rating: number; body: string },
): Promise<void> {
  const order = await getOrder(orderId);
  if (order.status !== 'delivered') throw httpError(400, 'You can leave a review once your order is delivered.');
  const item = order.items.find((i) => i.product_id === input.product_id);
  if (!item) throw httpError(400, 'That piece is not part of this order.');

  const { error } = await supabase.from('reviews').insert({
    order_id: order.id,
    product_id: item.product_id,
    name: order.customer_name.trim().split(/\s+/)[0],
    rating: input.rating,
    body: input.body,
  });
  if (error?.code === '23505') throw httpError(409, 'You have already reviewed this piece. Shukriya!');
  if (error?.code === '23503') throw httpError(410, 'This piece is no longer in the shop, so it cannot be reviewed.');
  if (error) throw error;

  notifyOwner({
    title: `New review: ${input.rating} out of 5`,
    body: `${order.customer_name}: ${input.body || item.name}`,
    url: '/admin',
  }).catch((err) => console.warn('Push notification failed:', err?.message ?? err));
}

export async function listReviews(): Promise<Review[]> {
  const { data, error } = await supabase.from('reviews').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Review[];
}

export async function setReviewStatus(id: string, status: ReviewStatus): Promise<Review> {
  const { data, error } = await supabase.from('reviews').update({ status }).eq('id', id).select().maybeSingle();
  if (error) throw error;
  if (!data) throw httpError(404, 'Review not found');
  return data as Review;
}
