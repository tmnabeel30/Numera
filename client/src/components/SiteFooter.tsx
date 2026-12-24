import { Link } from 'react-router-dom';
import { config } from '../config';
import { shownTypes } from '../lib/catalog';
import { useCatalog } from '../lib/useCatalog';
import { GENERAL_MSG, waLink } from '../lib/whatsapp';
import { trackWhatsApp } from '../lib/track';
import WaIcon from './WaIcon';

export default function SiteFooter({ floating = true }: { floating?: boolean }) {
  const { products } = useCatalog();
  const general = waLink(GENERAL_MSG);
  const phone = config.whatsappNumber.replace(/^(\d{2})(\d{5})(\d{5})$/, '+$1 $2 $3');
  return (
    <>
      <footer className="shop-footer">
        <div className="wrap shop-footer-grid">
          <div>
            <span className="brand">Numera</span>
            <p>Lehengas, Pakistani suits and abayas, picked by hand in Batla House, Delhi.</p>
            <a className="btn btn-wa" href={general} target="_blank" rel="noopener" onClick={() => trackWhatsApp('footer')}>
              <WaIcon size={18} /> WhatsApp us
            </a>
          </div>
          <nav aria-label="Shop by type">
            <h2>Shop</h2>
            <Link to="/shop">Shop all</Link>
            {shownTypes(products).map((c) => (
              <Link key={c.key} to={`/${c.slug}`}>
                {c.plural}
              </Link>
            ))}
          </nav>
          <nav aria-label="Help">
            <h2>Help</h2>
            <Link to="/track">Track your order</Link>
            <Link to="/account">My account and orders</Link>
            <Link to="/size-guide">Size guide</Link>
            <Link to="/faq">Questions and answers</Link>
            <Link to="/policies#shipping">Delivery</Link>
            <Link to="/policies#returns">Returns and refunds</Link>
            <Link to="/policies#cancellation">Cancellation</Link>
          </nav>
          <div>
            <h2>Visit</h2>
            <p>{config.shopAddress}</p>
            <p>{config.shopHours}</p>
            <a href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a>
            <a href={config.mapsUrl} target="_blank" rel="noopener">
              Get directions
            </a>
            {config.instagramUrl && (
              <a href={config.instagramUrl} target="_blank" rel="noopener">
                Instagram
              </a>
            )}
            <Link to="/about">About Numera</Link>
          </div>
        </div>
        <div className="wrap shop-footer-base">
          <span>© {new Date().getFullYear()} Numera. Prices in Indian Rupees.</span>
          <span>UPI · Cards · Netbanking · Cash on delivery</span>
          <span>
            <Link to="/policies#privacy">Privacy</Link> <Link to="/policies#terms">Terms</Link>{' '}
            <Link to="/admin">Shop portal</Link>
          </span>
        </div>
      </footer>
      {floating && (
        <a
          className="wa-float"
          href={general}
          target="_blank"
          rel="noopener"
          aria-label="Chat with Numera on WhatsApp"
          onClick={() => trackWhatsApp('float')}
        >
          <WaIcon size={30} />
        </a>
      )}
    </>
  );
}
