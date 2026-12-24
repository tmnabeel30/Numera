import { useEffect, useState } from 'react';
import { OwnerReview, Product } from '../types';
import { api } from '../lib/api';
import ReviewCard from './ReviewCard';

const LABELS = { pending: 'New: not on the website yet', published: 'On the website', hidden: 'Hidden' };

/** Owner: read reviews, put them on the website or hide them. */
export default function ReviewList({ products }: { products: Product[] }) {
  const [reviews, setReviews] = useState<OwnerReview[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api
      .listReviews()
      .then(setReviews)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the reviews.'));
  }, []);

  async function setStatus(id: string, status: OwnerReview['status']) {
    setBusy(id);
    setError('');
    try {
      const fresh = await api.setReviewStatus(id, status);
      setReviews((all) => all?.map((r) => (r.id === id ? fresh : r)) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the review.');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="panel">
      <h2>Reviews</h2>
      <p className="hint">
        Buyers can review a piece from their order page once you mark the order delivered. Show honest reviews, good and
        bad. Hide only rude or fake ones.
      </p>
      {error && <p className="form-error">{error}</p>}
      {!reviews && !error && <p className="hint">Loading reviews…</p>}
      {reviews?.length === 0 && <p className="hint">No reviews yet.</p>}
      {reviews?.map((r) => (
        <ReviewCard key={r.id} review={r}>
          <p className="hint">
            {products.find((p) => p.id === r.product_id)?.name ?? 'Removed piece'} · order #{r.order_id.slice(0, 8).toUpperCase()} ·{' '}
            <b>{LABELS[r.status]}</b>
          </p>
          <div className="order-actions">
            {r.status !== 'published' && (
              <button className="chip-btn" disabled={busy === r.id} onClick={() => setStatus(r.id, 'published')}>
                Show on website
              </button>
            )}
            {r.status !== 'hidden' && (
              <button className="chip-btn" disabled={busy === r.id} onClick={() => setStatus(r.id, 'hidden')}>
                Hide
              </button>
            )}
          </div>
        </ReviewCard>
      ))}
    </section>
  );
}
