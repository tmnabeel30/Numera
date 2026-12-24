import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { usePageMeta } from '../lib/meta';
import { PAGES } from '../lib/pages';
import { trackWhatsApp } from '../lib/track';
import { waLink } from '../lib/whatsapp';
import Crumbs from '../components/Crumbs';
import Page from '../components/Page';

/** Order number + mobile number → the order's page. No account needed. */
export default function Track() {
  usePageMeta(PAGES.track.title, PAGES.track.description);
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (code.replace(/[^0-9a-f]/gi, '').length !== 8) return setError('The order number has 8 letters and digits, like 1A2B3C4D.');
    if (phone.replace(/[^\d]/g, '').length < 8) return setError('Please enter the mobile number you ordered with.');
    setBusy(true);
    setError('');
    try {
      const { id } = await api.trackOrder(code, phone);
      navigate(`/order/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not look up the order. Please try again.');
      setBusy(false);
    }
  }

  return (
    <Page className="wrap checkout-wrap account-wrap">
      <Crumbs items={[{ label: 'Track your order' }]} />
      <section className="checkout-panel">
        <h1>Track your order</h1>
        <p className="checkout-sub">No account needed.</p>
        <form onSubmit={submit} noValidate>
          <label>
            Order number <small>In your order confirmation, after the #</small>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="1A2B3C4D" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={12} />
          </label>
          <label>
            Mobile number <small>The one you ordered with</small>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel" placeholder="10-digit mobile number" />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="btn-main" disabled={busy}>
            {busy ? 'Looking… this can take a minute' : 'Find my order'}
          </button>
        </form>
        <p className="summary-note">
          Lost the number?{' '}
          <a href={waLink("Assalamu alaikum! I'd like to know where my Numera order is. My name is ")} target="_blank" rel="noopener" onClick={() => trackWhatsApp('track')}>
            Ask us on WhatsApp
          </a>{' '}
          or see <Link to="/account">orders placed on this device</Link>.
        </p>
      </section>
    </Page>
  );
}
