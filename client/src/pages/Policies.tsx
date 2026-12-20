import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { config } from '../config';
import { waLink, GENERAL_MSG } from '../lib/whatsapp';

const UPDATED = '20 December 2026';

/**
 * Store policies — returns, shipping, cancellation, privacy, terms, contact.
 * Payment gateways check these exist before approving the account.
 */
export default function Policies() {
  const { hash } = useLocation();
  const phone = `+${config.whatsappNumber.replace(/^(\d{2})(\d{5})(\d{5})$/, '$1 $2 $3')}`;

  useEffect(() => {
    const prev = document.title;
    document.title = 'Returns, shipping & policies - Numera';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    const el = hash ? document.getElementById(hash.slice(1)) : null;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else window.scrollTo({ top: 0 });
  }, [hash]);

  return (
    <div className="checkout-shell">
      <header className="site-header">
        <div className="wrap">
          <Link className="brand" to="/">
            Numera<small>Batla House · Delhi</small>
          </Link>
        </div>
      </header>

      <main className="wrap checkout-wrap policy-wrap">
        <section className="checkout-panel policy">
          <h1>Policies</h1>
          <p className="checkout-sub">
            Numera · {config.shopAddress} · Last updated {UPDATED}
          </p>
          <nav className="policy-nav">
            <a href="#returns">Returns &amp; refunds</a>
            <a href="#shipping">Shipping</a>
            <a href="#cancellation">Cancellation</a>
            <a href="#payments">Payments</a>
            <a href="#privacy">Privacy</a>
            <a href="#terms">Terms</a>
            <a href="#contact">Contact</a>
          </nav>

          <h2 id="returns">Returns &amp; refunds</h2>
          <p>
            We want every piece to arrive exactly as you saw it. If something is wrong, you can
            return it <b>within 7 days of delivery</b>.
          </p>
          <h3>You can return a piece if:</h3>
          <ul>
            <li>It arrived damaged or defective (torn fabric, broken work, stains, missing pieces).</li>
            <li>It does not look like the photos on our website (clearly different colour, fabric or work).</li>
            <li>You received the wrong product, a mismatched set or the wrong size from what you ordered.</li>
          </ul>
          <h3>How to return</h3>
          <ol>
            <li>
              Open your order (from the link on your order confirmation, or{' '}
              <Link to="/account">My account</Link>) and tap <b>Request a return</b> - or message us
              on <a href={waLink(GENERAL_MSG)} target="_blank" rel="noopener">WhatsApp</a> with your
              order number.
            </li>
            <li>Tell us what is wrong and, if asked, share a few photos of the piece.</li>
            <li>
              Once approved, we arrange the pickup. In Delhi we collect it from your door; elsewhere
              we arrange a courier or reimburse standard return postage. Since the fault is ours, the
              return costs you nothing.
            </li>
          </ol>
          <h3>Conditions</h3>
          <ul>
            <li>The piece must be unused, unwashed and unaltered, with its tags and packaging.</li>
            <li>
              Small shade differences caused by screen settings or lighting are normal; a clearly
              different colour or design is a valid reason to return.
            </li>
            <li>We cannot accept returns for a change of mind, or for pieces stitched or altered to your measurements unless they are faulty.</li>
            <li>Requests made more than 7 days after delivery cannot be accepted.</li>
          </ul>
          <h3>Refunds</h3>
          <p>
            Once we receive and check the piece, we refund you the full amount you paid for it,
            usually within <b>5-7 working days</b>:
          </p>
          <ul>
            <li>Paid online: back to the same card, UPI or bank account, through Razorpay.</li>
            <li>Paid on delivery: by UPI or bank transfer to the details you give us.</li>
          </ul>
          <p>If you prefer, we can exchange it for the right piece or size instead, subject to stock.</p>

          <h2 id="shipping">Shipping</h2>
          <ul>
            <li><b>Delhi:</b> free hand delivery, usually within 1-3 days of confirming your order.</li>
            <li><b>Rest of India:</b> sent by courier, usually 4-7 working days after dispatch.</li>
            <li>
              <b>Outside India:</b> we ship worldwide by international courier with tracking, usually
              7-15 working days after dispatch. Shipping is shown at checkout. Customs duties or
              import taxes in your country, if any, are paid by the receiver.
            </li>
            <li>Pieces that need stitching or alterations take longer; we agree the date with you on call or WhatsApp.</li>
            <li>We confirm every order by call or WhatsApp before dispatch and share tracking when available.</li>
          </ul>

          <h2 id="cancellation">Cancellation</h2>
          <p>
            You can cancel free of charge any time before your order is dispatched - just message us
            on WhatsApp with your order number. If you paid online, we refund the full amount to
            your original payment method within 5-7 working days. Once dispatched, the return
            policy above applies.
          </p>

          <h2 id="payments">Payments</h2>
          <p>
            Online payments (UPI, debit and credit cards, netbanking, wallets and international
            cards) are processed securely by Razorpay. We never see or store your card or UPI
            details. All prices are in Indian Rupees; international cards are charged in rupees and
            your bank converts it. In India you can also pay on delivery.
          </p>

          <h2 id="privacy">Privacy</h2>
          <ul>
            <li>
              We collect only what we need to deliver your order: your name, phone number, delivery
              address, the items you order and, if you create an account, your email.
            </li>
            <li>We use it to confirm, deliver and support your orders, and to reply when you message us.</li>
            <li>
              Payments are handled by Razorpay under its own privacy policy. We use anonymous visit
              statistics to improve the site.
            </li>
            <li>We never sell your details. We share them only with the courier delivering your order, or when the law requires it.</li>
            <li>To see, correct or delete your details, message us on WhatsApp.</li>
          </ul>

          <h2 id="terms">Terms of use</h2>
          <ul>
            <li>This website is run by Numera, {config.shopAddress}.</li>
            <li>
              Prices and availability can change. Every order is confirmed by us; if a piece turns
              out to be unavailable after you pay, we refund you in full.
            </li>
            <li>Product photos show the actual piece or the same design; see the return policy for how we handle differences.</li>
            <li>Please give a correct phone number and address - we cannot be responsible for delays caused by wrong details.</li>
            <li>These terms follow the laws of India; any dispute is subject to the courts of New Delhi.</li>
          </ul>

          <h2 id="contact">Contact</h2>
          <p>
            <b>Numera</b>
            <br />
            {config.shopAddress}
            <br />
            {config.shopHours}
            <br />
            Phone / WhatsApp:{' '}
            <a href={waLink(GENERAL_MSG)} target="_blank" rel="noopener">
              {phone}
            </a>
          </p>
          <p>
            <Link className="btn btn-gold" to="/">
              Back to the collection
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
