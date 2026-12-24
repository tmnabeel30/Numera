import { FormEvent, useState } from 'react';
import { OrderItem } from '../types';
import { api } from '../lib/api';

const WORDS = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Loved it'];

/** Stars and a few words for one delivered piece. */
export default function ReviewForm({ orderId, item }: { orderId: string; item: OrderItem }) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rating) return setError('Please pick 1 to 5 stars.');
    setBusy(true);
    setError('');
    try {
      await api.addReview(orderId, { product_id: item.product_id, rating, body: body.trim() });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your review.');
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p className="form-ok">Shukriya! Your review of {item.name} is with us. It shows on the website once we have read it.</p>;

  return (
    <form className="review-form" onSubmit={submit} noValidate>
      <fieldset>
        <legend>{item.name}</legend>
        <div className="star-pick">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={n <= rating ? 'is-on' : ''}>
              <input type="radio" name={`rating-${item.product_id}`} checked={rating === n} onChange={() => setRating(n)} />
              <span aria-hidden="true">★</span>
              <span className="sr-only">
                {n} out of 5: {WORDS[n]}
              </span>
            </label>
          ))}
          <em>{WORDS[rating]}</em>
        </div>
      </fieldset>
      <label>
        Tell others about it <small>Optional: the fabric, the fit, the colour</small>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={1000} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn-main" disabled={busy}>
        {busy ? 'Sending…' : 'Send review'}
      </button>
      <p className="summary-note">Your first name shows with it. Nothing else from your order does.</p>
    </form>
  );
}
