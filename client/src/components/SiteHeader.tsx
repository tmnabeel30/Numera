import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { config } from '../config';
import { shownTypes } from '../lib/catalog';
import { useCatalog } from '../lib/useCatalog';
import { useCart } from '../lib/cart';
import { useAuth } from '../lib/auth';
import { useWishlist } from '../lib/wishlist';
import { GENERAL_MSG, waLink } from '../lib/whatsapp';
import { trackWhatsApp } from '../lib/track';
import { BagIcon, CloseIcon, HeartIcon, MenuIcon, SearchIcon, UserIcon } from './Icons';
import WaIcon from './WaIcon';

/** The season line, one message at a time so it stays a single row on a phone. */
function Ribbon() {
  const parts = config.promo.split('·').map((s: string) => s.trim()).filter(Boolean);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (parts.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % parts.length), 4000);
    return () => clearInterval(t);
  }, [parts.length]);
  return (
    <div className="ribbon">
      <span className="ribbon-all">{parts.join(' · ')}</span>
      <span className="ribbon-one" key={i} aria-hidden="true">
        {parts[i]}
      </span>
    </div>
  );
}

export default function SiteHeader({ ribbon = false }: { ribbon?: boolean }) {
  const { products } = useCatalog();
  const { count, openCart } = useCart();
  const { session, openAuth } = useAuth();
  const { ids } = useWishlist();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);

  const cats = shownTypes(products);

  useEffect(() => {
    setMenu(false);
    setSearching(false);
  }, [pathname, search]);

  useEffect(() => {
    if (searching) inputRef.current?.focus();
  }, [searching]);

  useEffect(() => {
    if (!menu) return;
    const opener = document.activeElement as HTMLElement | null;
    menuCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      opener?.focus();
    };
  }, [menu]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = q.trim();
    setSearching(false);
    navigate(text ? `/shop?q=${encodeURIComponent(text)}` : '/shop');
  }

  const account = () => {
    setMenu(false);
    if (session) navigate('/account');
    else openAuth();
  };

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {ribbon && <Ribbon />}
      <header className="shop-header">
        <div className="wrap shop-header-top">
          <div className="shop-header-side">
            <button className="icon-btn only-small" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu}>
              <MenuIcon />
            </button>
            <button className="icon-btn" onClick={() => setSearching((s) => !s)} aria-label="Search" aria-expanded={searching}>
              <SearchIcon />
              <span className="icon-label">Search</span>
            </button>
          </div>
          <Link className="brand" to="/" aria-label="Numera, home">
            Numera<small>Batla House · Delhi</small>
          </Link>
          <div className="shop-header-side is-end">
            <button className="icon-btn only-large" onClick={account} aria-label={session ? 'My account' : 'Log in'}>
              <UserIcon />
            </button>
            <Link className="icon-btn" to="/wishlist" aria-label={`Wishlist, ${ids.length} saved`}>
              <HeartIcon />
              {ids.length > 0 && <span className="icon-count">{ids.length}</span>}
            </Link>
            <button className="icon-btn" onClick={openCart} aria-label={`Open bag, ${count} items`}>
              <BagIcon />
              {count > 0 && <span className="icon-count">{count}</span>}
            </button>
          </div>
        </div>

        <nav className="shop-nav" aria-label="Shop">
          <div className="wrap">
            <NavLink to="/shop">Shop all</NavLink>
            {cats.map((c) => (
              <NavLink key={c.key} to={`/${c.slug}`}>
                {c.plural}
              </NavLink>
            ))}
            <Link to="/#visit">Visit us</Link>
          </div>
        </nav>

        {searching && (
          <form className="search-panel" role="search" onSubmit={submit}>
            <div className="wrap">
              <SearchIcon />
              <input
                ref={inputRef}
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setSearching(false)}
                placeholder="Search: chiffon, pink gharara, black abaya…"
                aria-label="Search the shop"
              />
              <button className="btn btn-gold">Search</button>
            </div>
          </form>
        )}
      </header>

      {menu && (
        <div className="menu-overlay" onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="menu-panel" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="menu-head">
              <span className="brand">Numera</span>
              <button ref={menuCloseRef} className="icon-btn" onClick={() => setMenu(false)} aria-label="Close menu">
                <CloseIcon />
              </button>
            </div>
            <nav className="menu-links" aria-label="Menu">
              <Link to="/shop">Shop all</Link>
              {cats.map((c) => (
                <Link key={c.key} to={`/${c.slug}`}>
                  {c.plural}
                </Link>
              ))}
            </nav>
            <nav className="menu-links is-small" aria-label="Help">
              <button onClick={account}>{session ? 'My account and orders' : 'Log in or create account'}</button>
              <Link to="/wishlist">Wishlist</Link>
              <Link to="/track">Track your order</Link>
              <Link to="/size-guide">Size guide</Link>
              <Link to="/faq">Questions and answers</Link>
              <Link to="/about">About Numera</Link>
              <Link to="/policies">Returns, shipping and policies</Link>
            </nav>
            <a className="btn btn-wa" href={waLink(GENERAL_MSG)} target="_blank" rel="noopener" onClick={() => trackWhatsApp('menu')}>
              <WaIcon size={18} /> Chat on WhatsApp
            </a>
          </div>
        </div>
      )}
    </>
  );
}
