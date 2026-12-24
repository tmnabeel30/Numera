import { Review } from '../types';
import Stars from './Stars';

export default function ReviewCard({ review, children }: { review: Review; children?: React.ReactNode }) {
  return (
    <article className="review">
      <Stars value={review.rating} />
      {review.body && <p>{review.body}</p>}
      <small>
        {review.name} · bought at Numera ·{' '}
        {new Date(review.created_at).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
      </small>
      {children}
    </article>
  );
}
