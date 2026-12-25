import { useEffect, useState, FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckoutPayload, Order, PaymentConfig, PaymentMethod, PublicOrder } from '../types';
import { api } from '../lib/api';
import { config } from '../config';
import { useCart } from '../lib/cart';
import { useAuth } from '../lib/auth';
import { waLink, orderMsg, orderCode } from '../lib/whatsapp';
import WaIcon from '../components/WaIcon';
import { getSource, trackPurchase } from '../lib/track';
import { openCheckout, PaymentCancelled } from '../lib/razorpay';
import { COUNTRIES, countryName } from '../lib/countries';
import { inr } from '../lib/orderInfo';
import PolicyLinks from '../components/PolicyLinks';
import { rememberPin, savedPin } from '../components/PinCheck';
import { deliveryFor } from '../lib/delivery';
import { rememberOrder } from '../lib/myOrders';
import { lineOut } from '../lib/product';

/** An order whose online payment has not gone through yet. */
interface Unpaid {
  order: Order;
  message: string;
}

export default function Checkout() {
  const { items, subtotal, hasSoldOut, clear, openCart } = useCart();
  const { session, user, ready, openAuth } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState(savedPin);
  const [note, setNote] = useState('');
  const [country, setCountry] = useState('IN');
  const [method, setMethod] = useState<PaymentMethod>('cod');
  const [payCfg, setPayCfg] = useState<PaymentConfig | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState<Order | null>(null);
  const [unpaid, setUnpaid] = useState<Unpaid | null>(null);

  const abroad = country !== 'IN';
  const onlineReady = Boolean(payCfg?.online);
  const shipping = abroad ? payCfg?.intl_shipping ?? 0 : 0;
  const total = subtotal + shipping;
  const dial = COUNTRIES.find((c) => c.code === country)?.dial ?? '+';

  useEffect(() => {
    const prev = document.title;
    document.title = 'Checkout - Numera';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    api
      .paymentConfig()
      .then((cfg) => {
        setPayCfg(cfg);
        if (cfg.online) setMethod('online');
      })
      .catch(() => setPayCfg({ online: false, key_id: null, intl_shipping: 0 }));
  }, []);

  // Outside India there is no cash on delivery.
  useEffect(() => {
    if (abroad) setMethod('online');
  }, [abroad]);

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
        // Saved addresses end with the pincode; it has its own box here.
        const saved = /^(.*?)[\s,-]*([1-9]\d{5})\s*$/s.exec(p.address);
        setAddress((v) => v || (saved ? saved[1] : p.address));
        if (saved) setPin((v) => v || saved[2]);
        if (p.phone.startsWith('+')) {
          const match = COUNTRIES.filter((c) => c.code !== 'IN').find((c) => p.phone.startsWith(c.dial));
          if (match) setCountry((v) => (v === 'IN' ? match.code : v));
        }
      })
      .catch(() => {
        /* prefill is a convenience — checkout works without it */
      });
  }, [session, user]);

  function finish(order: Order) {
    trackPurchase(
      order.id,
      Number(order.total),
      order.items.map((i) => ({ id: i.product_id, name: i.name, price: i.price, qty: i.qty })),
    );
    setUnpaid(null);
    setPlaced(order);
    window.scrollTo({ top: 0 });
  }

  /** Open Razorpay for an order; marks it placed once paid. */
  async function takePayment(order: Order, checkout: CheckoutPayload) {
    try {
      const result = await openCheckout(checkout, { email: user?.email ?? undefined });
      setSending(true);
      try {
        const verified = await api.verifyPayment(order.id, { ...result });
        finish({ ...order, ...verified, customer_name: order.customer_name });
      } catch {
        // Money may have moved even if our check failed: the order page asks Razorpay directly.
        window.location.href = `/order/${order.id}`;
      }
    } catch (err) {
      const message =
        err instanceof PaymentCancelled
          ? err.lastError
            ? `Payment failed: ${err.lastError}`
            : 'Payment was not completed.'
          : err instanceof Error
            ? err.message
            : 'Payment could not start.';
      setUnpaid({ order, message });
      window.scrollTo({ top: 0 });
    } finally {
      setSending(false);
    }
  }

  async function retryPayment() {
    if (!unpaid) return;
    setSending(true);
    setError('');
    try {
      const { order, checkout } = await api.payOrder(unpaid.order.id);
      if (!checkout) {
        finish({ ...unpaid.order, ...order, customer_name: unpaid.order.customer_name });
        return;
      }
      setSending(false);
      await takePayment(unpaid.order, checkout);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the payment. Please try again.');
      setSending(false);
    }
  }

  async function payOnDelivery() {
    if (!unpaid) return;
    setSending(true);
    setError('');
    try {
      const updated: PublicOrder = await api.switchToCod(unpaid.order.id);
      finish({ ...unpaid.order, ...updated, customer_name: unpaid.order.customer_name });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the order. Please try again.');
    } finally {
      setSending(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!name.trim()) return setError('Please enter your name.');
    const digits = phone.replace(/[^\d]/g, '');
    if (!abroad && !/^(91|0)?[6-9]\d{9}$/.test(digits))
      return setError('Please enter a valid 10-digit mobile number.');
    if (abroad && (digits.length < 8 || digits.length > 15))
      return setError(`Please enter your phone number with country code, e.g. ${dial} ...`);
    if (address.trim().length < 10)
      return setError(
        abroad
          ? 'Please enter your full address: house/flat, street, city, postcode.'
          : 'Please enter your full delivery address (house, street, area, city).',
      );
    if (!abroad && !deliveryFor(pin)) return setError('Please enter your 6-digit pincode.');
    if (hasSoldOut) return setError('A piece in your bag has sold out. Please remove it to go on.');
    if (method === 'online' && !onlineReady)
      return setError('Online payment is not available right now. Please message us on WhatsApp to order.');

    // Abroad numbers keep their country code; a number typed without "+" gets the selected one.
    const phoneOut = abroad
      ? phone.trim().startsWith('+') || phone.trim().startsWith('00')
        ? phone.trim()
        : `${dial}${digits}`
      : phone.trim();

    setSending(true);
    try {
      const { order, checkout, payment_error } = await api.placeOrder({
        customer_name: name.trim(),
        phone: phoneOut,
        address: abroad
          ? `${address.trim()}, ${countryName(country)}`
          : address.includes(pin)
            ? address.trim()
            : `${address.trim()}, ${pin}`,
        // Which channel brought this customer (Instagram, a QR poster, a WhatsApp share…)
        // lands in the order note, so the owner can see what marketing works.
        note: [note.trim(), getSource() && `[Source: ${getSource()}]`].filter(Boolean).join(' ').slice(0, 500),
        country,
        payment_method: method,
        items: items.map((i) => ({ product_id: i.product.id, qty: i.qty, size: i.size })),
      });
      // The order is saved now (paid or not), so the bag can go.
      rememberOrder(order);
      if (!abroad) rememberPin(pin);
      clear();
      if (method !== 'online') {
        finish(order);
        return;
      }
      if (!checkout) {
        setUnpaid({ order, message: payment_error || 'The payment window could not open.' });
        window.scrollTo({ top: 0 });
        return;
      }
      setSending(false);
      await takePayment(order, checkout);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place the order. Please try again.');
    } finally {
      setSending(false);
    }
  }

  const paidOnline = placed?.payment_status === 'paid';

  return (
    <div className="checkout-shell">
      <header className="site-header">
        <div className="wrap">
          <Link className="brand" to="/">
            Numera<small>Batla House · Delhi</small>
          </Link>
          {items.length > 0 && !placed && !unpaid && (
            <Link className="text-link" to="/shop">
              Keep shopping
            </Link>
          )}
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
              Order <b>#{orderCode(placed)}</b> is placed{paidOnline ? ' and paid' : ''}.
            </p>
            <p>
              {paidOnline
                ? 'Your payment is received. '
                : 'You pay on delivery - nothing is charged now. '}
              We will call or WhatsApp you on <b>{placed.phone}</b> to confirm, then{' '}
              {placed.country && placed.country !== 'IN'
                ? 'ship it to you with tracking.'
                : 'deliver it to your address.'}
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
              {Number(placed.shipping) > 0 && (
                <div className="done-row">
                  <span>Shipping abroad</span>
                  <span>{inr(placed.shipping)}</span>
                </div>
              )}
              <div className="done-row done-total">
                <span>Total {paidOnline ? '(paid online)' : '(pay on delivery)'}</span>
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
            <Link className="btn btn-outline-dark" to={`/order/${placed.id}`}>
              Track this order
            </Link>
            <Link className="btn btn-outline-dark" to="/shop">
              Continue shopping
            </Link>
            <p className="summary-note">
              Something not right when it arrives? Returns within 7 days of delivery -{' '}
              <Link to="/policies#returns">see the return policy</Link>.
            </p>
          </section>
        ) : unpaid ? (
          <section className="checkout-panel checkout-done">
            <div className="done-mark done-mark-warn" aria-hidden="true">
              !
            </div>
            <h1>Payment not completed</h1>
            <p className="done-code">
              Your order <b>#{orderCode(unpaid.order)}</b> is saved - {inr(Number(unpaid.order.total))}.
            </p>
            <p>{unpaid.message} No money is taken until a payment succeeds. If money did leave your account, it will show as paid here within a few minutes.</p>
            {error && <p className="form-error">{error}</p>}
            <button className="btn-main" disabled={sending} onClick={retryPayment}>
              {sending ? 'Please wait…' : 'Try paying again (UPI, card, netbanking)'}
            </button>
            {unpaid.order.country === 'IN' && (
              <button className="btn btn-outline-dark" disabled={sending} onClick={payOnDelivery}>
                Pay on delivery instead
              </button>
            )}
            <Link className="btn btn-outline-dark" to={`/order/${unpaid.order.id}`}>
              Open my order page
            </Link>
            <a
              className="btn btn-wa"
              href={waLink(`Assalamu alaikum! My payment for Numera order #${orderCode(unpaid.order)} did not go through. Can you help?`)}
              target="_blank"
              rel="noopener"
            >
              <WaIcon size={18} /> Get help on WhatsApp
            </a>
          </section>
        ) : items.length === 0 ? (
          <section className="checkout-panel checkout-empty">
            <h1>Your bag is empty</h1>
            <p>Browse the collection and add something you love.</p>
            <Link className="btn btn-gold" to="/shop">
              Back to the collection
            </Link>
          </section>
        ) : (
          <div className="checkout-grid">
            <section className="checkout-panel">
              <h1>Checkout</h1>
              <p className="checkout-sub">
                {abroad
                  ? `We ship worldwide · Shipping to ${countryName(country)}: ${inr(shipping)}`
                  : `${config.deliveryNote} · Pay online or on delivery`}
              </p>
              {ready && !session && (
                <p className="checkout-login-hint">
                  <button type="button" className="link-btn" onClick={openAuth}>
                    Log in
                  </button>{' '}
                  to keep your orders in one place and skip typing your details next time, or just
                  continue as a guest below.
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
                  Deliver to
                  <select value={country} onChange={(e) => setCountry(e.target.value)} autoComplete="country">
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {abroad ? 'Phone / WhatsApp number' : 'Mobile number'}{' '}
                  <small>We confirm every order on this number</small>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={abroad ? `${dial} phone number` : '10-digit mobile number'}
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
                    placeholder={
                      abroad
                        ? 'House/flat, street, city, state/region, postcode'
                        : 'House no., street, area, landmark, city'
                    }
                    rows={3}
                    autoComplete="street-address"
                    required
                  />
                </label>
                {!abroad && (
                  <label>
                    Pincode{' '}
                    {deliveryFor(pin) && (
                      <small>
                        {deliveryFor(pin)!.title}. {deliveryFor(pin)!.note}
                      </small>
                    )}
                    <input
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit pincode"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                    />
                  </label>
                )}
                <label>
                  Note for us <small>Optional — size, colour preference, delivery time…</small>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    maxLength={500}
                  />
                </label>

                <fieldset className="pay-options">
                  <legend>How would you like to pay?</legend>
                  {onlineReady && (
                    <label className={`pay-option${method === 'online' ? ' selected' : ''}`}>
                      <input
                        type="radio"
                        name="pay"
                        checked={method === 'online'}
                        onChange={() => setMethod('online')}
                      />
                      <span>
                        <b>Pay online</b>
                        <small>
                          {abroad
                            ? 'Visa, Mastercard, Amex and other international cards'
                            : 'UPI, cards, netbanking, wallets - secured by Razorpay'}
                        </small>
                      </span>
                    </label>
                  )}
                  {!abroad && (
                    <label className={`pay-option${method === 'cod' ? ' selected' : ''}`}>
                      <input
                        type="radio"
                        name="pay"
                        checked={method === 'cod'}
                        onChange={() => setMethod('cod')}
                      />
                      <span>
                        <b>Cash on delivery</b>
                        <small>Pay in cash or UPI when it arrives</small>
                      </span>
                    </label>
                  )}
                  {abroad && !onlineReady && payCfg && (
                    <p className="form-error">
                      Ordering from abroad needs online payment, which is not available this
                      moment. Please{' '}
                      <a href={waLink('Assalamu alaikum! I would like to order from outside India.')} target="_blank" rel="noopener">
                        message us on WhatsApp
                      </a>{' '}
                      and we will help you order.
                    </p>
                  )}
                </fieldset>

                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <button className="btn-main" disabled={sending || (abroad && !onlineReady)}>
                  {sending
                    ? method === 'online'
                      ? 'Opening secure payment…'
                      : 'Placing your order…'
                    : method === 'online'
                      ? `Pay ${inr(total)}`
                      : `Place order · ${inr(total)}`}
                </button>
                <p className="checkout-trust">
                  {method === 'online' ? 'Secure payment by Razorpay' : 'Nothing charged now'}. We confirm by call or
                  WhatsApp. 7-day returns if it is not as shown.
                </p>
                <PolicyLinks />
              </form>
            </section>

            <aside className="checkout-panel checkout-summary">
              <h2>
                Your bag{' '}
                <button type="button" className="link-btn" onClick={openCart}>
                  Change
                </button>
              </h2>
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
                    {lineOut(p, size) && <span className="form-error">Sold out</span>}
                  </div>
                  <span className="summary-price">{inr(Number(p.price) * qty)}</span>
                </div>
              ))}
              {abroad && (
                <div className="summary-row summary-ship">
                  <span>Shipping to {countryName(country)}</span>
                  <span className="summary-price">{inr(shipping)}</span>
                </div>
              )}
              <div className="summary-total">
                <span>Total</span>
                <b>{inr(total)}</b>
              </div>
              <p className="summary-note">
                {abroad
                  ? 'Prices are in Indian Rupees; your card converts them to your currency.'
                  : 'Delivery is free across Delhi.'}
              </p>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
