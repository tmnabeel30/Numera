import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Order, OrderStatus, Profile } from '../types';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { orderCode } from '../lib/whatsapp';
import { deviceOrders } from '../lib/myOrders';
import { paymentLine, RETURN_STATUS_LABELS } from '../lib/orderInfo';
import Page from '../components/Page';

const inr = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;

/** Customer-facing status copy — friendlier than the portal's labels. */
const STATUS_INFO: Record<OrderStatus, { label: string; note: string }> = {
  awaiting_payment: { label: 'Payment pending', note: 'The payment did not go through - open the order to pay or switch to cash on delivery.' },
  pending: { label: 'Placed', note: "We'll call or WhatsApp you shortly to confirm." },
  confirmed: { label: 'Confirmed', note: 'Being prepared — delivery is on its way soon.' },
  delivered: { label: 'Delivered', note: 'Enjoy! Shukriya for shopping with Numera.' },
  cancelled: { label: 'Cancelled', note: 'This order was cancelled. Message us with any questions.' },
};

function when(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function Account() {
  const { session, user, ready, signOut, openAuth } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const prev = document.title;
    document.title = 'My account - Numera';
    return () => {
      document.title = prev;
    };
  }, []);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!ready) return;
    if (!session) {
      setStatus('ready');
      return;
    }
    setStatus('loading');
    Promise.all([api.listMyOrders(), api.getProfile()])
      .then(([o, p]) => {
        setOrders(o);
        setProfile(p);
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }, [ready, session, attempt]);

  const guestOrders = deviceOrders();
  const displayName =
    profile?.full_name || (user?.user_metadata?.full_name as string | undefined) || '';

  return (
    <Page className="wrap checkout-wrap account-wrap">
        {!ready ? null : !session ? (
          <>
          <section className="checkout-panel checkout-empty">
            <h1>My account</h1>
            <p>Log in to see your orders and saved delivery details.</p>
            <button className="btn btn-gold" onClick={openAuth}>
              Log in / Create account
            </button>
            <Link className="btn btn-outline-dark" to="/">
              Back to the collection
            </Link>
          </section>
          <section className="checkout-panel">
            <h2>Ordered without an account?</h2>
            {guestOrders.length === 0 ? (
              <p className="hint">
                Orders placed on this phone or computer show up here. Ordered somewhere else? Open the link from
                your order confirmation, or message us with your name and number.
              </p>
            ) : (
              <div className="account-orders">
                {guestOrders.map((o) => (
                  <Link key={o.id} className="device-order" to={`/order/${o.id}`}>
                    <b>#{o.id.slice(0, 8).toUpperCase()}</b>
                    <span>{when(o.at)}</span>
                    <span>{inr(o.total)}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
          </>
        ) : (
          <>
            <div className="account-head">
              <div>
                <h1>{displayName ? `Salaam, ${displayName.split(' ')[0]}!` : 'My account'}</h1>
                <p className="checkout-sub">{user?.email}</p>
              </div>
              <button
                className="btn-quiet"
                onClick={async () => {
                  await signOut();
                  navigate('/');
                }}
              >
                Log out
              </button>
            </div>

            {profile && (
              <section className="checkout-panel account-details">
                <h2>Delivery details</h2>
                <p className="account-detail-row">
                  <b>{profile.full_name}</b> · {profile.phone}
                </p>
                <p className="account-detail-row">{profile.address}</p>
                <p className="summary-note">
                  Used to prefill checkout — it updates each time you order.
                </p>
              </section>
            )}

            <section className="checkout-panel">
              <h2>My orders</h2>
              {status === 'loading' && <p className="hint">Loading your orders…</p>}
              {status === 'error' && (
                <div className="account-empty">
                  <p className="form-error">Could not load your orders right now.</p>
                  <button className="chip-btn" onClick={() => setAttempt((n) => n + 1)}>
                    Try again
                  </button>
                </div>
              )}
              {status === 'ready' && orders.length === 0 && (
                <div className="account-empty">
                  <p>No orders yet — your next one will show up here.</p>
                  <Link className="btn btn-gold" to="/">
                    Browse the collection
                  </Link>
                </div>
              )}
              <div className="account-orders">
                {orders.map((o) => {
                  const info = STATUS_INFO[o.status];
                  return (
                    <div key={o.id} className="order-card">
                      <div className="order-top">
                        <b>#{orderCode(o)}</b>
                        <span className={`status-badge status-${o.status}`}>{info.label}</span>
                        <span className={`pay-badge pay-${o.payment_status}`}>{paymentLine(o)}</span>
                        {o.return_status && (
                          <span className={`status-badge return-${o.return_status}`}>
                            {RETURN_STATUS_LABELS[o.return_status]}
                          </span>
                        )}
                        <span className="order-when">{when(o.created_at)}</span>
                      </div>
                      <p className="account-status-note">{info.note}</p>
                      <div className="order-items">
                        {o.items.map((i) => (
                          <div key={`${i.product_id}::${i.size ?? ''}`} className="order-item-row">
                            <span>
                              {i.name}
                              {i.size ? ` (${i.size})` : ''} × {i.qty}
                            </span>
                            <span>{inr(i.price * i.qty)}</span>
                          </div>
                        ))}
                        <div className="order-item-row order-total">
                          <span>Total</span>
                          <span>{inr(o.total)}</span>
                        </div>
                      </div>
                      <div className="item-actions">
                        <Link className="chip-btn" to={`/order/${o.id}`}>
                          {o.status === 'awaiting_payment'
                            ? 'Pay now'
                            : o.return_eligible
                              ? 'View · Request a return'
                              : 'View order'}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
    </Page>
  );
}
