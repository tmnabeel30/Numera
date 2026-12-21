import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Product } from '../types';
import { cachedProducts, fetchProducts } from '../lib/productFeed';
import { config } from '../config';
import { waLink, GENERAL_MSG, VIDEO_CALL_MSG, shareStoreMsg, waShareLink } from '../lib/whatsapp';
import { CATEGORIES, HOME_TITLE, HOME_DESCRIPTION, categoryBySlug } from '../lib/catalog';
import { usePageMeta } from '../lib/meta';
import { trackWhatsApp } from '../lib/track';
import { galleryOf } from '../lib/product';
import { LOOKS, CATEGORY_ART, HERO_ART, lookMsg } from '../lib/lookbook';
import ProductCard from '../components/ProductCard';
import ProductModal from '../components/ProductModal';
import BagButton from '../components/BagButton';
import AccountButton from '../components/AccountButton';
import PolicyLinks from '../components/PolicyLinks';
import WaIcon from '../components/WaIcon';

type Sort = 'new' | 'price-asc' | 'price-desc';

export default function Storefront() {
  const { pathname } = useLocation();
  const current = categoryBySlug(pathname.replace(/^\//, ''));
  // Last visit's catalogue shows instantly; fresh data replaces it a moment later.
  const [products, setProducts] = useState<Product[]>(() => cachedProducts() ?? []);
  // The three main categories always show; the others once they have a piece (or are open).
  const shownCategories = CATEGORIES.filter(
    (c) => c.main || c.key === current?.key || products.some((p) => p.category === c.key),
  );
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [selected, setSelected] = useState<Product | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(() =>
    cachedProducts() ? 'ready' : 'loading',
  );

  usePageMeta(current?.title ?? HOME_TITLE, current?.description ?? HOME_DESCRIPTION);

  useEffect(() => {
    fetchProducts()
      .then((data) => {
        setProducts(data);
        setStatus('ready');
      })
      // Keep showing the saved catalogue if the refresh fails; error only when there is none.
      .catch(() => setStatus((s) => (s === 'ready' ? s : 'error')));
  }, []);

  // Moving between category pages starts at the top, like a fresh page.
  useEffect(() => {
    if (current) window.scrollTo({ top: 0 });
  }, [current]);

  const general = waLink(GENERAL_MSG);
  const videoCall = waLink(VIDEO_CALL_MSG);
  const shareStore = waShareLink(shareStoreMsg());

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = products.filter(
      (p) =>
        (!current || p.category === current.key) &&
        (!q || p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)),
    );
    if (sort === 'price-asc') return [...filtered].sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') return [...filtered].sort((a, b) => b.price - a.price);
    // Featured pieces first; the sort is stable, so the shop's own order holds within each group.
    return [...filtered].sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  }, [products, current, search, sort]);

  /** Cover photo for each "shop by occasion" tile: the shop's first photographed piece. */
  const tileCover = (key: string) => {
    const inCat = products.filter((p) => p.category === key && galleryOf(p)[0]);
    const pick = inCat.find((p) => p.featured && !p.sold_out) ?? inCat.find((p) => !p.sold_out) ?? inCat[0];
    return pick ? galleryOf(pick)[0] : undefined;
  };

  const wa = (where: string) => () => trackWhatsApp(where);

  return (
    <>
      <div className="ribbon">{config.promo}</div>

      <header className="site-header">
        <div className="wrap">
          <Link className="brand" to="/">
            Numera<small>Batla House · Delhi</small>
          </Link>
          <nav className="header-nav" aria-label="Main">
            {CATEGORIES.map((c) => (
              <Link
                key={c.key}
                className={`nav-link${current?.key === c.key ? ' is-current' : ''}`}
                to={`/${c.slug}`}
              >
                {c.plural}
              </Link>
            ))}
            <a className="btn-wa-small" href={general} target="_blank" rel="noopener" onClick={wa('header')}>
              <WaIcon size={16} /> <span className="hide-xs">WhatsApp</span>
            </a>
            <AccountButton />
            <BagButton />
          </nav>
        </div>
      </header>

      <section className={`hero${current ? ' hero-compact' : ' hero-has-photo'}`}>
        <div className="hero-urdu" aria-hidden="true">
          نمیرا
        </div>
        {!current && (
          <div className="hero-photo" aria-hidden="true">
            <img src={HERO_ART} alt="" fetchPriority="high" />
          </div>
        )}
        <div className="wrap">
          <div className="hero-inner">
            {current ? (
              <>
                <p className="hero-eyebrow">
                  <Link to="/">Numera</Link> · {current.occasion}
                </p>
                <h1>{current.heading}</h1>
                <p>{current.blurb}</p>
                <div className="hero-actions">
                  <a className="btn btn-gold" href="#collection">
                    See all {current.plural.toLowerCase()}
                  </a>
                  <a className="btn btn-outline" href={videoCall} target="_blank" rel="noopener" onClick={wa('hero-video')}>
                    See them on a video call
                  </a>
                </div>
              </>
            ) : (
              <>
                <p className="hero-eyebrow">Lehengas · Pakistani Suits · Abayas</p>
                <h1>
                  Dressed for every <em>shaadi</em>, every <em>Eid</em>.
                </h1>
                <p>
                  Bridal lehengas, Pakistani suits and abayas, picked by hand in Batla House. Browse
                  here, see any piece live on a WhatsApp video call, and pay only when it reaches
                  your door.
                </p>
                <div className="hero-actions">
                  <a className="btn btn-gold" href="#occasions">
                    Shop the collection
                  </a>
                  <a className="btn btn-outline" href={videoCall} target="_blank" rel="noopener" onClick={wa('hero-video')}>
                    <WaIcon size={18} /> Book a video call
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="trust-strip">
        <div className="wrap trust-grid">
          <div className="trust-item">
            <b>Pay your way</b>
            <span>UPI, cards online, or cash on delivery</span>
          </div>
          <div className="trust-item">
            <b>Free delivery in Delhi</b>
            <span>We hand deliver it ourselves</span>
          </div>
          <div className="trust-item">
            <b>Live video shopping</b>
            <span>See the fabric before you order</span>
          </div>
          <div className="trust-item">
            <b>Try it in store</b>
            <span>Sultanate Plaza, Batla House</span>
          </div>
        </div>
      </div>

      <main>
        {!current && (
          <section className="section occasions" id="occasions">
            <div className="wrap">
              <p className="section-eyebrow">Shop by occasion</p>
              <h2 className="section-title">What are you dressing for?</h2>
              <div className="occasion-grid">
                {shownCategories.map((c) => {
                  const cover = tileCover(c.key);
                  const count = products.filter((p) => p.category === c.key && !p.sold_out).length;
                  return (
                    <Link key={c.key} to={`/${c.slug}`} className="occasion-tile">
                      <img src={cover ?? CATEGORY_ART[c.key] ?? HERO_ART} alt="" loading="lazy" />
                      <span className="occasion-text">
                        <small>{c.occasion}</small>
                        <b>{c.plural}</b>
                        {status === 'ready' && count > 0 && <em>{count} {count === 1 ? "piece" : "pieces"} in stock →</em>}
                        {status === 'ready' && count === 0 && <em>Ask us on WhatsApp →</em>}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        <section className="section" id="collection">
          <div className="wrap">
            <div className="section-head">
              <div>
                <p className="section-eyebrow">The Collection</p>
                <h2 className="section-title">{current ? current.plural : 'New in store'}</h2>
              </div>
              <div className="filters" role="group" aria-label="Filter by category">
                <Link className={`chip${!current ? ' is-active' : ''}`} to="/#collection">
                  All
                </Link>
                {shownCategories.map((c) => (
                  <Link
                    key={c.key}
                    className={`chip${current?.key === c.key ? ' is-active' : ''}`}
                    to={`/${c.slug}`}
                  >
                    {c.plural}
                  </Link>
                ))}
              </div>
            </div>

            <div className="toolbar">
              <div className="search-box">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  placeholder="Search: chiffon, bridal, black abaya…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search products"
                />
              </div>
              <select
                className="sort-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                aria-label="Sort products"
              >
                <option value="new">Recommended</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
              </select>
            </div>

            <div className="grid" aria-live="polite">
              {status === 'loading' &&
                Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="card skeleton-card" aria-hidden="true">
                    <div className="card-frame skeleton" />
                    <div className="card-info">
                      <div className="skeleton skeleton-line" />
                      <div className="skeleton skeleton-line short" />
                    </div>
                  </div>
                ))}
              {status === 'error' && (
                <div className="grid-empty">
                  Could not load the collection right now. Please refresh, or message us on WhatsApp
                  and we'll send you pictures directly.
                </div>
              )}
              {status === 'ready' && visible.length === 0 && (
                <div className="grid-empty">
                  {search
                    ? `Nothing matches “${search}”. Try another word, or message us on WhatsApp. We may have it in store.`
                    : `New ${current ? current.plural.toLowerCase() : 'pieces'} are being photographed. Message us on WhatsApp and we'll send you what's in store today.`}
                  <a className="btn btn-wa grid-empty-btn" href={general} target="_blank" rel="noopener" onClick={wa('empty-grid')}>
                    <WaIcon size={18} /> Ask on WhatsApp
                  </a>
                </div>
              )}
              {status === 'ready' &&
                visible.map((p) => <ProductCard key={p.id} product={p} onOpen={setSelected} />)}
            </div>
          </div>
        </section>

        <section className="section lookbook" id="lookbook">
          <div className="wrap">
            <p className="section-eyebrow">The Numera Lookbook</p>
            <h2 className="section-title">
              {current ? `${current.plural} styling ideas` : 'Looks for the shaadi season'}
            </h2>
            <p className="lookbook-intro">
              Like a look? Tap it and send it to us on WhatsApp. We'll show you the pieces we have
              in store that match it, on a video call or when you visit.
            </p>
            <div className="lookbook-grid">
              {(current ? LOOKS.filter((l) => l.category === current.key || l.category === null) : LOOKS).map((l) => (
                <a
                  key={l.src}
                  className="look"
                  href={waLink(lookMsg(l))}
                  target="_blank"
                  rel="noopener"
                  onClick={wa('lookbook')}
                >
                  <img src={l.src} alt={l.title} loading="lazy" />
                  <span className="look-text">
                    <b>{l.title}</b>
                    <small>{l.note}</small>
                    <em>
                      <WaIcon size={14} /> Ask for this look
                    </em>
                  </span>
                </a>
              ))}
            </div>
            <p className="lookbook-note">
              Lookbook photos are styling inspiration. Ask us for photos of the real pieces in stock.
            </p>
          </div>
        </section>

        <section className="section video-shop">
          <div className="wrap video-grid">
            <div>
              <p className="section-eyebrow">Live video shopping</p>
              <h2 className="section-title">Can't come to Batla House? We'll bring the shop to your phone.</h2>
              <p>
                Book a free WhatsApp video call. We'll show you the pieces you like up close: the
                fabric, the embroidery, how it falls. You order on the call and pay when it's
                delivered. You can bring your mother, sister or the whole bridal party onto the call.
              </p>
            </div>
            <div className="video-card">
              <ol className="video-steps">
                <li>
                  <span>
                    <b>Message us</b> with the occasion and your budget
                  </span>
                </li>
                <li>
                  <span>
                    <b>Pick a time</b> that suits you
                  </span>
                </li>
                <li>
                  <span>
                    <b>See it live</b>, choose, and pay on delivery
                  </span>
                </li>
              </ol>
              <a className="btn btn-wa" href={videoCall} target="_blank" rel="noopener" onClick={wa('video-section')}>
                <WaIcon size={18} /> Book my video call
              </a>
            </div>
          </div>
        </section>

        <section className="section share-band">
          <div className="wrap share-grid">
            <div>
              <p className="section-eyebrow">Planning with family?</p>
              <h2 className="section-title">Send Numera to your family group</h2>
              <p>
                Choosing a shaadi or Eid outfit is a group decision. Share the collection in one tap.
                {config.referralOffer && (
                  <>
                    {' '}
                    <b className="share-offer">{config.referralOffer}</b>: just mention who sent
                    you when you order.
                  </>
                )}
              </p>
            </div>
            <div className="share-actions">
              <a className="btn btn-wa" href={shareStore} target="_blank" rel="noopener" onClick={wa('share-store')}>
                <WaIcon size={18} /> Share on WhatsApp
              </a>
              {config.whatsappChannelUrl && (
                <a className="btn btn-outline-dark" href={config.whatsappChannelUrl} target="_blank" rel="noopener" onClick={wa('channel')}>
                  Get new arrivals on our WhatsApp channel
                </a>
              )}
              {config.instagramUrl && (
                <a className="btn btn-outline-dark" href={config.instagramUrl} target="_blank" rel="noopener">
                  Follow us on Instagram
                </a>
              )}
            </div>
          </div>
        </section>

        <section className="section visit" id="visit">
          <div className="wrap visit-grid">
            <div>
              <p className="section-eyebrow">Visit Us</p>
              <h2 className="section-title">Come and feel the fabric yourself</h2>
              <p>
                Photos show the design. In the shop you can feel the fabric. Drop in to try before
                you buy, or message us on WhatsApp for more pictures, sizes and prices of anything
                you like.
              </p>
            </div>
            <div className="visit-card">
              <div className="visit-row">
                <b>Address</b>
                <span>{config.shopAddress}</span>
              </div>
              <div className="visit-row">
                <b>Timings</b>
                <span>{config.shopHours}</span>
              </div>
              <div className="visit-row">
                <b>Delivery</b>
                <span>{config.deliveryNote}. Outside Delhi? Ask us on WhatsApp.</span>
              </div>
              <div className="visit-actions">
                <a className="btn btn-wa" href={general} target="_blank" rel="noopener" onClick={wa('visit')}>
                  Message us on WhatsApp
                </a>
                <a className="btn btn-outline" href={config.mapsUrl} target="_blank" rel="noopener">
                  Get directions
                </a>
              </div>
              {config.reviewUrl && (
                <a className="visit-review" href={config.reviewUrl} target="_blank" rel="noopener">
                  Shopped with us? Leave a Google review ★
                </a>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap">
          <span className="brand">Numera</span>
          <p>{config.shopAddress}</p>
          <p className="footer-links">
            {CATEGORIES.map((c) => (
              <Link key={c.key} to={`/${c.slug}`}>
                {c.plural} in Delhi
              </Link>
            ))}
            {config.instagramUrl && (
              <a href={config.instagramUrl} target="_blank" rel="noopener">
                Instagram
              </a>
            )}
          </p>
          <PolicyLinks className="footer-links" />
          <p>
            © {new Date().getFullYear()} Numera · All prices in Indian Rupees · We ship worldwide ·{' '}
            <Link to="/admin">Shop portal</Link>
          </p>
        </div>
      </footer>

      <a
        className="wa-float"
        href={general}
        target="_blank"
        rel="noopener"
        aria-label="Chat with Numera on WhatsApp"
        onClick={wa('float')}
      >
        <WaIcon size={30} />
      </a>

      <ProductModal product={selected} onClose={() => setSelected(null)} />
    </>
  );
}
