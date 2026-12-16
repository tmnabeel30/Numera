import { useEffect, useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Order } from '../types';
import { api } from '../lib/api';
import { config } from '../config';
import { useCart } from '../lib/cart';
import { useAuth } from '../lib/auth';
import { waLink, orderMsg, orderCode } from '../lib/whatsapp';
import WaIcon from '../components/WaIcon';
import { getSource, trackPurchase } from '../lib/track';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function Checkout() {
  const { items, subtotal, clear } = useCart();
  const { session, user, ready, openAuth } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState<Order | null>(null);

  useEffect(() => {
    const prev = document.title;
    document.title = 'Checkout - Numera';
    return () => {
      document.title = prev;
    };
  }, []);

  // Prefill from the customer's saved details (their last order), falling
  // back to the name they signed up with. Never overwrite what they typed.
  useEffect(() => {
    if (!session) return;
    setName((v) => v || (user?.user_metadata?.full_name as string) || '');
    api
      .getProfile()
      .then((p) => {
        if (!p) return;
        setName((v) => v || p.full_name);
        setPhone((v) => v || p.phone);
        setAddress((v) => v || p.address);
      })
      .catch(() => {
        /* prefill is a convenience — checkout works without it */
      });
  }, [session, user]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!name.trim()) return setError('Please enter your name.');
    if (!/^(\+?91|0)?[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, '')))
      return setError('Please enter a valid 10-digit mobile number.');
    if (address.trim().length < 10)
      return setError('Please enter your full delivery address (house, street, area, pincode).');

    setSending(true);
    try {
      const order = await api.placeOrder({
        customer_name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        // Which channel brought this customer (Instagram, a QR poster, a WhatsApp share…)
        // lands in the order note, so the owner can see what marketing works.
        note: [note.trim(), getSource() && `[Source: ${getSource()}]`].filter(Boolean).join(' ').slice(0, 500),
        items: items.map((i) => ({ product_id: i.product.id, qty: i.qty, size: i.size })),
      });
      trackPurchase(
        order.id,
        Number(order.total),
        order.items.map((i) => ({ id: i.product_id, name: i.name, price: i.price, qty: i.qty })),
      );
      clear();
      setPlaced(order);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place the order. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="checkout-shell">
      <header className="site-header">
        <div className="wrap">
          <Link className="brand" to="/">
            Numera<small>Batla House · Delhi</small>
          </Link>
        </div>
      </header>

      <main className="wrap checkout-wrap">
        {placed ? (
          <section className="checkout-panel checkout-done">
            <div className="done-mark" aria-hidden="true">
              ✓
            </div>
            <h1>Shukriya, {placed.customer_name.split(' ')[0]}!</h1>
            <p className="done-code">
              Order <b>#{orderCode(placed)}</b> is placed.
            </p>
            <p>
              We will call or WhatsApp you on <b>{placed.phone}</b> shortly to confirm, then hand
              deliver it to your address. You pay on delivery — nothing is charged now.
            </p>
            <div className="done-summary">
              {placed.items.map((i) => (
                <div key={`${i.product_id}::${i.size ?? ''}`} className="done-row">
                  <span>
                    {i.name}
                    {i.size ? ` (${i.size})` : ''} × {i.qty}
                  </span>
                  <span>{inr(i.price * i.qty)}</span>
                </div>
              ))}
              <div className="done-row done-total">
                <span>Total (pay on delivery)</span>
                <span>{inr(Number(placed.total))}</span>
              </div>
            </div>
            <a
              className="btn btn-wa"
              href={waLink(orderMsg(placed))}
              target="_blank"
              rel="noopener"
            >
              <WaIcon size={18} /> Confirm faster on WhatsApp
            </a>
            {session && (
              <Link className="btn btn-outline-dark" to="/account">
                Track it in My orders
              </Link>
            )}
            <Link className="btn btn-outline-dark" to="/">
              Continue shopping
            </Link>
          </section>
        ) : items.length === 0 ? (
          <section className="checkout-panel checkout-empty">
            <h1>Your bag is empty</h1>
            <p>Browse the collection and add something you love.</p>
            <Link className="btn btn-gold" to="/">
              Back to the collection
            </Link>
          </section>
        ) : (
          <div className="checkout-grid">
            <section className="checkout-panel">
              <h1>Checkout</h1>
              <p className="checkout-sub">
                {config.deliveryNote} · Pay on delivery — no advance payment.
              </p>
              {ready && !session && (
                <p className="checkout-login-hint">
                  <button type="button" className="link-btn" onClick={openAuth}>
                    Log in
                  </button>{' '}
                  to track this order and skip typing your details next time — or just continue as
                  a guest below.
                </p>
              )}
              <form onSubmit={submit} noValidate>
                <label>
                  Your name
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    autoComplete="name"
                    maxLength={80}
                    required
                  />
                </label>
                <label>
                  Mobile number <small>We confirm every order on this number</small>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                  />
                </label>
                <label>
                  Delivery address
                  <textarea
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House no., street, area, landmark, city, pincode"
                    rows={3}
                    autoComplete="street-address"
                    required
                  />
                </label>
                <label>
                  Note for us <small>Optional — size, colour preference, delivery time…</small>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    maxLength={500}
                  />
                </label>
                {error && <p className="form-error">{error}</p>}
                <button className="btn-main" disabled={sending}>
                  {sending ? 'Placing your order…' : `Place order · ${inr(subtotal)}`}
                </button>
                <p className="checkout-trust">
                  ✦ No online payment · ✦ We confirm on call/WhatsApp · ✦ {config.deliveryNote}
                </p>
              </form>
            </section>

            <aside className="checkout-panel checkout-summary">
              <h2>Your bag</h2>
              {items.map(({ product: p, qty, size }) => (
                <div key={`${p.id}::${size ?? ''}`} className="summary-row">
                  {p.image_url ? (
                    <img className="summary-thumb" src={p.image_url} alt="" />
                  ) : (
                    <div className="summary-thumb summary-thumb-empty">N</div>
                  )}
                  <div className="summary-info">
                    <span className="summary-name">{p.name}</span>
                    <span className="summary-meta">
                      {size ? `Size ${size} · ` : ''}Qty {qty}
                    </span>
                  </div>
                  <span className="summary-price">{inr(Number(p.price) * qty)}</span>
                </div>
              ))}
              <div className="summary-total">
                <span>Total</span>
                <b>{inr(subtotal)}</b>
              </div>
              <p className="summary-note">Delivery is free across Delhi.</p>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
