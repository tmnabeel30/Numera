import { Link } from 'react-router-dom';
import { config } from '../config';
import { usePageMeta } from '../lib/meta';
import { trackWhatsApp } from '../lib/track';
import { VIDEO_CALL_MSG, waLink } from '../lib/whatsapp';
import Crumbs from '../components/Crumbs';
import Page from '../components/Page';
import WaIcon from '../components/WaIcon';

export default function About() {
  usePageMeta(
    'About Numera | Boutique in Batla House, Jamia Nagar, Delhi',
    'Numera is a boutique in Sultanate Plaza, Batla House, New Delhi, selling Pakistani suits, ghararas, lehengas and abayas in store and online.',
  );
  return (
    <Page className="wrap plain-main prose">
      <Crumbs items={[{ label: 'About' }]} />
      <h1 className="section-title">A boutique in Batla House, and on your phone</h1>
      <p className="plain-lead">
        Numera is a shop in Sultanate Plaza, Batla House. We sell Pakistani suits, ghararas, shararas, lehengas and
        abayas for shaadis, Eid and every day.
      </p>
      <p>
        Everything on this website comes from the same shop. You can order here, ask to see a piece on a WhatsApp
        video call, or come in and try it on.
      </p>
      <h2>How we work</h2>
      <ul>
        <li>We call or WhatsApp you to confirm every order before it leaves the shop.</li>
        <li>In Delhi we bring it to your door ourselves, free. Elsewhere it goes by courier.</li>
        <li>Pay online or on delivery in India. Orders from abroad are paid online.</li>
        <li>
          If a piece is damaged, wrong or not as shown, you can{' '}
          <Link to="/policies#returns">return it within 7 days</Link>.
        </li>
      </ul>
      <h2>Visit us</h2>
      <p>
        {config.shopAddress}
        <br />
        {config.shopHours}
      </p>
      <p className="prose-actions">
        <a className="btn btn-gold" href={config.mapsUrl} target="_blank" rel="noopener">
          Get directions
        </a>
        <a className="btn btn-wa" href={waLink(VIDEO_CALL_MSG)} target="_blank" rel="noopener" onClick={() => trackWhatsApp('about')}>
          <WaIcon size={18} /> Book a video call
        </a>
      </p>
    </Page>
  );
}
