import { usePageMeta } from '../lib/meta';
import { trackWhatsApp } from '../lib/track';
import { waLink } from '../lib/whatsapp';
import Crumbs from '../components/Crumbs';
import Page from '../components/Page';
import { AbayaSizes, SuitSizes } from '../components/SizeGuide';
import WaIcon from '../components/WaIcon';

const MSG =
  'Assalamu alaikum! Can you help me with my size?\n\nPiece: \nHeight: \nBust: \nWaist: \nHips: ';

export default function SizeGuidePage() {
  usePageMeta(
    'Size guide: abayas and Pakistani suits | Numera, Delhi',
    'How to choose your abaya size (52 to 60) and suit size (S to XXL), and how to measure yourself at home.',
  );
  return (
    <Page className="wrap plain-main prose">
      <Crumbs items={[{ label: 'Size guide' }]} />
      <h1 className="section-title">Size guide</h1>
      <p className="plain-lead">
        Use these as a general guide. Every design is cut a little differently, so if you are between sizes, send us
        your measurements and we'll check the piece itself.
      </p>
      <AbayaSizes />
      <p>Abaya sizes are the length in inches, from shoulder to hem. If you wear heels, go one size longer.</p>
      <SuitSizes />
      <p>The kameez chest is about two inches bigger than your own bust, so there is room to move.</p>
      <h2>How to measure</h2>
      <ul>
        <li><b>Bust:</b> around the fullest part, tape level, not tight.</li>
        <li><b>Waist:</b> around the narrowest part.</li>
        <li><b>Hips:</b> around the widest part, about 8 inches below the waist.</li>
        <li><b>Abaya length:</b> from the top of your shoulder straight down to the floor, less an inch.</li>
      </ul>
      <p>The easiest way: measure a kameez or abaya that already fits you well, laid flat.</p>
      <p>
        <a className="btn btn-wa" href={waLink(MSG)} target="_blank" rel="noopener" onClick={() => trackWhatsApp('size-guide')}>
          <WaIcon size={18} /> Ask us about your size
        </a>
      </p>
    </Page>
  );
}
