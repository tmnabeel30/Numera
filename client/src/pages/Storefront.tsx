import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '../types';
import { api } from '../lib/api';
import { config } from '../config';
import { waLink, GENERAL_MSG } from '../lib/whatsapp';
import ProductCard from '../components/ProductCard';
import ProductModal from '../components/ProductModal';
import BagButton from '../components/BagButton';
import AccountButton from '../components/AccountButton';
import WaIcon from '../components/WaIcon';

type Filter = 'all' | 'suit' | 'abaya';
type Sort = 'new' | 'price-asc' | 'price-desc';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'suit', label: 'Pakistani Suits' },
  { key: 'abaya', label: 'Abayas' },
];

export default function Storefront() {
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('new');
  const [selected, setSelected] = useState<Product | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const prev = document.title;
    document.title = 'Numera - Pakistani Suits & Abayas, Batla House Delhi';
    return () => {
      document.title = prev;
    };
  }, []);

  useEffect(() => {
    api
      .listProducts()
      .then((data) => {
        setProducts(data);
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }, []);

  const general = waLink(GENERAL_MSG);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = products.filter(
      (p) =>
        (filter === 'all' || p.category === filter) &&
        (!q || p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)),
    );
    if (sort === 'price-asc') return [...filtered].sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') return [...filtered].sort((a, b) => b.price - a.price);
    // Featured pieces first; the sort is stable, so the API's newest-first order holds within each group.
    return [...filtered].sort((a, b) => Number(!!b.featured) - Number(!!a.featured));
  }, [products, filter, search, sort]);

  return (
    <>
      <div className="ribbon">{config.deliveryNote} · Pay on delivery</div>

      <header className="site-header">
        <div className="wrap">
          <a className="brand" href="#">
            Numera<small>Batla House · Delhi</small>
          </a>
          <nav className="header-nav">
            <a className="nav-link" href="#collection">
              Collection
            </a>
            <a className="nav-link" href="#visit">
              Visit us
            </a>
            <a className="btn-wa-small" href={general} target="_blank" rel="noopener">
              <WaIcon size={16} /> WhatsApp
            </a>
            <AccountButton />
            <BagButton />
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="hero-urdu" aria-hidden="true">
          نمیرا
        </div>
        <div className="wrap">
          <div className="hero-inner">
            <p className="hero-eyebrow">Pakistani Suits · Abayas</p>
            <h1>
              Elegance, stitched in <em>tradition</em>.
            </h1>
            <p>
              From Batla House to your doorstep — handpicked Pakistani suits and graceful abayas.
              Add what you love to your bag, order in a minute, and pay only when it arrives.
            </p>
            <div className="hero-actions">
              <a className="btn btn-gold" href="#collection">
                Browse the collection
              </a>
              <a className="btn btn-outline" href={general} target="_blank" rel="noopener">
                Chat on WhatsApp
              </a>
            </div>
            <div className="hero-meta">
              <span>Delhi-wide delivery</span>
              <span>Pay on delivery</span>
              <span>Sultanate Plaza, Batla House</span>
            </div>
          </div>
        </div>
      </section>

      <main>
        <section className="section" id="collection">
          <div className="wrap">
            <div className="section-head">
              <div>
                <p className="section-eyebrow">The Collection</p>
                <h2 className="section-title">New in store</h2>
              </div>
              <div className="filters" role="group" aria-label="Filter products">
                {FILTERS.map((f) => (
                  <button
                    key={f.key}
                    className={`chip${filter === f.key ? ' is-active' : ''}`}
                    onClick={() => setFilter(f.key)}
                  >
                    {f.label}
                  </button>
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
                  placeholder="Search the collection…"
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
                <option value="new">Newest first</option>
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
                  — we will happily send you pictures directly.
                </div>
              )}
              {status === 'ready' && visible.length === 0 && (
                <div className="grid-empty">
                  {search
                    ? `Nothing matches “${search}”. Try a different word, or message us on WhatsApp — we may have it in store.`
                    : 'Nothing here yet — new pieces are added regularly. Message us on WhatsApp to see the latest collection.'}
                </div>
              )}
              {status === 'ready' &&
                visible.map((p) => <ProductCard key={p.id} product={p} onOpen={setSelected} />)}
            </div>
          </div>
        </section>

        <section className="section visit" id="visit">
          <div className="wrap visit-grid">
            <div>
              <p className="section-eyebrow">Visit Us</p>
              <h2 className="section-title">Come see the fabric for yourself</h2>
              <p>
                Photos show the design — the shop shows the feel. Drop in to try before you buy, or
                simply message us on WhatsApp and we'll send more pictures, sizes and prices of
                anything you like.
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
                <span>{config.deliveryNote}</span>
              </div>
              <a className="btn btn-wa" href={general} target="_blank" rel="noopener">
                Message us on WhatsApp
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap">
          <span className="brand">Numera</span>
          <p>{config.shopAddress}</p>
          <p>
            © {new Date().getFullYear()} Numera · All prices in Indian Rupees ·{' '}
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
      >
        <WaIcon size={30} />
      </a>

      <ProductModal product={selected} onClose={() => setSelected(null)} />
    </>
  );
}
