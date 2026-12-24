import { useCallback, useEffect, useState, FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PublicOrder, ReturnReason } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { openCheckout, PaymentCancelled } from '../lib/razorpay';
import { waLink } from '../lib/whatsapp';
import { inr, paymentLine, RETURN_REASON_LABELS, RETURN_STATUS_LABELS } from '../lib/orderInfo';
import { countryName } from '../lib/countries';
import ReviewForm from '../components/ReviewForm';
import WaIcon from '../components/WaIcon';
import Page from '../components/Page';

const STATUS_COPY: Record<PublicOrder['status'], { label: string; note: string }> = {
  awaiting_payment: { label: 'Waiting for payment', note: 'Complete the payment to place this order.' },
  pending: { label: 'Placed', note: "We'll call or WhatsApp you shortly to confirm." },
  confirmed: { label: 'Confirmed', note: 'Being prepared - it will be on its way soon.' },
  delivered: { label: 'Delivered', note: 'Enjoy! Shukriya for shopping with Numera.' },
  cancelled: { label: 'Cancelled', note: 'This order was cancelled. Message us with any questions.' },
};

/** Order status for anyone with the link: pay, switch to COD, or ask for a return. */
export default function OrderPage() {
  const { id = '' } = useParams();
  const { session } = useAuth();
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showReturn, setShowReturn] = useState(false);
  const [reason, setReason] = useState<ReturnReason>('not_as_shown');
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');

  const code = id.slice(0, 8).toUpperCase();

  const load = useCallback(() => {
    api
      .orderStatus(id)
      .then((o) => {
        setOrder(o);
        setLoadError('');
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Could not load this order.'));
  }, [id]);

  useEffect(() => {
    const prev = document.title;
    document.title = `Order #${code} - Numera`;
    load();
    return () => {
      document.title = prev;
    };
  }, [code, load]);

  async function pay() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { order: fresh, checkout } = await api.payOrder(id);
      setOrder(fresh);
      if (!checkout) return;
      setBusy(false);
      const result = await openCheckout(checkout);
      setBusy(true);
      setOrder(await api.verifyPayment(id, { ...result }));
      setMessage('Payment received - shukriya! Your order is placed.');
    } catch (err) {
      if (err instanceof PaymentCancelled)
        setError(err.lastError ? `Payment failed: ${err.lastError}` : 'Payment was not completed.');
      else setError(err instanceof Error ? err.message : 'Payment could not start.');
      load();
    } finally {
      setBusy(false);
    }
  }

  async function cod() {
    setBusy(true);
    setError('');
    try {
      setOrder(await api.switchToCod(id));
      setMessage('Done - you will pay on delivery. We will call you to confirm.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the order.');
    } finally {
      setBusy(false);
    }
  }

  async function submitReturn(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (note.trim().length < 10) return setError('Please tell us briefly what is wrong with the piece.');
    if (!session && phone.replace(/[^\d]/g, '').length < 10)
      return setError('Please enter the mobile number you ordered with.');
    setBusy(true);
    try {
      setOrder(
        await api.requestReturn(id, { reason, note: note.trim(), phone: phone.trim() || undefined }),
      );
      setShowReturn(false);
      setMessage(
        'Return requested. We will WhatsApp you within a day to arrange the pickup - you may be asked for a few photos.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the request.');
    } finally {
      setBusy(false);
    }
  }

  const info = order ? STATUS_COPY[order.status] : null;
  // One review per piece, however many sizes of it were ordered.
  const toReview =
    order?.status === 'delivered' && order.reviewed
      ? order.items.filter((i, at, all) => !order.reviewed!.includes(i.product_id) && all.findIndex((x) => x.product_id === i.product_id) === at)
      : [];
  const unpaidOnline =
    order?.payment_method === 'online' &&
    order.payment_status !== 'paid' &&
    order.payment_status !== 'refunded' &&
    order.status !== 'cancelled';

  return (
    <Page className="wrap checkout-wrap account-wrap">
        <section className="checkout-panel">
          <h1>Order #{code}</h1>
          {loadError && (
            <div className="account-empty">
              <p className="form-error">{loadError}</p>
              <button className="chip-btn" onClick={load}>
                Try again
              </button>
            </div>
          )}
          {!order && !loadError && <p className="hint">Loading your order…</p>}
          {order && info && (
            <>
              <div className="order-top">
                <span className={`status-badge status-${order.status}`}>{info.label}</span>
                <span className={`pay-badge pay-${order.payment_status}`}>{paymentLine(order)}</span>
                {order.return_status && (
                  <span className={`status-badge return-${order.return_status}`}>
                    {RETURN_STATUS_LABELS[order.return_status]}
                  </span>
                )}
              </div>
              <OrderSteps order={order} />
              <p className="account-status-note">{info.note}</p>
              {message && <p className="form-ok">{message}</p>}
              {error && <p className="form-error">{error}</p>}

              <div className="order-items">
                {order.items.map((i) => (
                  <div key={`${i.product_id}::${i.size ?? ''}`} className="order-item-row">
                    <span>
                      {i.name}
                      {i.size ? ` (${i.size})` : ''} × {i.qty}
                    </span>
                    <span>{inr(i.price * i.qty)}</span>
                  </div>
                ))}
                {Number(order.shipping) > 0 && (
                  <div className="order-item-row">
                    <span>Shipping to {countryName(order.country)}</span>
                    <span>{inr(order.shipping)}</span>
                  </div>
                )}
                <div className="order-item-row order-total">
                  <span>Total</span>
                  <span>{inr(order.total)}</span>
                </div>
              </div>

              {unpaidOnline && (
                <div className="order-actions">
                  <button className="btn-main" disabled={busy} onClick={pay}>
                    {busy ? 'Please wait…' : `Pay ${inr(order.total)} now`}
                  </button>
                  {order.country === 'IN' && order.status === 'awaiting_payment' && (
                    <button className="btn btn-outline-dark" disabled={busy} onClick={cod}>
                      Pay on delivery instead
                    </button>
                  )}
                </div>
              )}

              {toReview.length > 0 && !showReturn && (
                <section className="order-reviews" id="review">
                  <h2>How was it?</h2>
                  {toReview.map((i) => (
                    <ReviewForm key={i.product_id} orderId={order.id} item={i} />
                  ))}
                </section>
              )}

              {order.return_eligible && !showReturn && (
                <div className="order-actions">
                  <button className="btn btn-outline-dark" onClick={() => setShowReturn(true)}>
                    Request a return
                  </button>
                  <p className="summary-note">
                    Returns are open for 7 days after delivery if the piece is damaged, not as shown
                    in the photos, or the wrong product.
                  </p>
                </div>
              )}

              {showReturn && (
                <form className="return-form" onSubmit={submitReturn} noValidate>
                  <h2>Request a return</h2>
                  <fieldset className="pay-options">
                    <legend>What is wrong?</legend>
                    {(Object.keys(RETURN_REASON_LABELS) as ReturnReason[]).map((r) => (
                      <label key={r} className={`pay-option${reason === r ? ' selected' : ''}`}>
                        <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />
                        <span>
                          <b>{RETURN_REASON_LABELS[r]}</b>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    Tell us more <small>What is different or damaged? For cash-on-delivery orders, add your UPI ID for the refund.</small>
                    <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} />
                  </label>
                  {!session && (
                    <label>
                      Mobile number you ordered with
                      <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
                    </label>
                  )}
                  <button className="btn-main" disabled={busy}>
                    {busy ? 'Sending…' : 'Send return request'}
                  </button>
                  <button type="button" className="btn-quiet" onClick={() => setShowReturn(false)}>
                    Cancel
                  </button>
                </form>
              )}

              <div className="order-actions">
                <a
                  className="btn btn-wa"
                  href={waLink(`Assalamu alaikum! I have a question about my Numera order #${code}.`)}
                  target="_blank"
                  rel="noopener"
                >
                  <WaIcon size={18} /> Ask us on WhatsApp
                </a>
                <Link className="btn btn-outline-dark" to="/shop">
                  Continue shopping
                </Link>
              </div>
            </>
          )}
        </section>
    </Page>
  );
}

/** Where the order is: placed, confirmed, delivered. */
function OrderSteps({ order }: { order: PublicOrder }) {
  if (order.status === 'cancelled' || order.status === 'awaiting_payment') return null;
  const at = { pending: 0, confirmed: 1, delivered: 2 }[order.status];
  return (
    <ol className="order-steps">
      {['Placed', 'Confirmed', 'Delivered'].map((label, i) => (
        <li key={label} className={i <= at ? 'is-done' : ''} aria-current={i === at ? 'step' : undefined}>
          {label}
        </li>
      ))}
    </ol>
  );
}
