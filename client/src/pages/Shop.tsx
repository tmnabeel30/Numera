import { useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { categoryBySlug, shownTypes } from '../lib/catalog';
import { usePageMeta } from '../lib/meta';
import { trackWhatsApp } from '../lib/track';
import { useCatalog } from '../lib/useCatalog';
import { applyFilters, COLOURS, coloursOf, PRICES, Sort, SORTS, sortProducts } from '../lib/filters';
import { galleryOf, sizesOf } from '../lib/product';
import { GENERAL_MSG, waLink } from '../lib/whatsapp';
import Page from '../components/Page';
import Crumbs from '../components/Crumbs';
import ProductCard from '../components/ProductCard';
import ProductRow from '../components/ProductRow';
import CardSkeletons from '../components/CardSkeletons';
import WaIcon from '../components/WaIcon';

/** Everything in the shop, or one type of piece, with search, filters and sorting kept in the address. */
export default function Shop() {
  const { pathname } = useLocation();
  const current = categoryBySlug(pathname.replace(/^\/|\/$/g, ''));
  const [params, setParams] = useSearchParams();
  const { products, status } = useCatalog();
  const [open, setOpen] = useState(false);

  const get = (k: string) => params.get(k) ?? '';
  const filters = {
    q: get('q').trim(),
    price: get('price'),
    size: get('size'),
    colour: get('colour'),
    inStock: get('stock') === '1',
    sort: (SORTS.find((s) => s.key === get('sort'))?.key ?? 'recommended') as Sort,
  };
  const set = (k: string, v: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v) next.set(k, v);
        else next.delete(k);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const clear = () =>
    setParams((prev) => new URLSearchParams(prev.get('sort') ? { sort: prev.get('sort')! } : {}), { replace: true });

  const base = current ? products.filter((p) => p.category === current.key) : products;
  const visible = applyFilters(base, filters);
  const active = [filters.price, filters.size, filters.colour, filters.inStock].filter(Boolean).length;

  // Offer only choices that lead somewhere.
  const prices = PRICES.filter((b) => base.some((p) => Number(p.price) >= b.min && Number(p.price) < b.max));
  const sizes = [...new Set(base.flatMap(sizesOf))].sort(bySize);
  const colours = COLOURS.filter((c) => base.some((p) => coloursOf(p).includes(c.key)));
  const types = shownTypes(products);
  const cats = current && !types.includes(current) ? [...types, current] : types;

  const heading = filters.q ? `Results for “${filters.q}”` : current?.heading ?? 'Everything in the shop';
  usePageMeta(
    current?.title ?? (filters.q ? `${filters.q} | Search | Numera` : 'Shop Pakistani Suits, Ghararas & Abayas Online | Numera, Delhi'),
    current?.description ??
      'Shop every piece in store at Numera, Batla House: Pakistani suits, ghararas, shararas, abayas and more. Pay online or on delivery, with free delivery in Delhi.',
    undefined,
    Boolean(filters.q),
  );

  const others = sortProducts(
    products.filter((p) => !p.sold_out && galleryOf(p).length > 0 && p.category !== current?.key),
    'recommended',
  ).slice(0, 4);

  return (
    <Page>
      <div className="wrap shop-head">
        <Crumbs items={current ? [{ label: 'Shop', to: '/shop' }, { label: current.plural }] : [{ label: 'Shop' }]} />
        <h1 className="section-title">{heading}</h1>
        {current && <p>{current.blurb}</p>}
      </div>

      <div className="wrap">
        <nav className="chip-scroll" aria-label="Type of piece">
          <Link className={`chip${!current ? ' is-active' : ''}`} to="/shop">
            All
          </Link>
          {cats.map((c) => (
            <Link key={c.key} className={`chip${current?.key === c.key ? ' is-active' : ''}`} to={`/${c.slug}`}>
              {c.plural}
            </Link>
          ))}
        </nav>

        <div className="shop-bar">
          <button className="chip shop-filter-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="filters">
            Filter{active > 0 ? ` (${active})` : ''}
          </button>
          <span className="shop-count" role="status">
            {status === 'ready' ? `${visible.length} ${visible.length === 1 ? 'piece' : 'pieces'}` : ''}
          </span>
          <select className="sort-select" value={filters.sort} onChange={(e) => set('sort', e.target.value === 'recommended' ? '' : e.target.value)} aria-label="Sort by">
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className={`shop-filters${open ? ' is-open' : ''}`} id="filters">
          <Choice label="Price" value={filters.price} onChange={(v) => set('price', v)} options={prices.map((p) => [p.key, p.label])} />
          <Choice label="Size" value={filters.size} onChange={(v) => set('size', v)} options={sizes.map((s) => [s, s])} />
          <Choice label="Colour" value={filters.colour} onChange={(v) => set('colour', v)} options={colours.map((c) => [c.key, c.label])} />
          <label className="stock-toggle">
            <input type="checkbox" checked={filters.inStock} onChange={(e) => set('stock', e.target.checked ? '1' : '')} />
            In stock only
          </label>
          {(active > 0 || filters.q) && (
            <button className="link-btn" onClick={clear}>
              Clear all
            </button>
          )}
        </div>

        {status === 'error' ? (
          <p className="grid-empty">
            Could not load the collection right now. Please refresh, or message us on WhatsApp and we'll send you
            pictures directly.
          </p>
        ) : status === 'ready' && visible.length === 0 ? (
          <div className="shop-empty">
            <h2>{filters.q || active ? 'Nothing matches that' : `No ${current?.plural.toLowerCase() ?? 'pieces'} online right now`}</h2>
            <p>
              {filters.q || active
                ? 'Try another word or fewer filters. We may also have it in store.'
                : "Message us and we'll tell you what we have in store."}
            </p>
            <div>
              {(filters.q || active > 0) && (
                <button className="btn btn-outline-dark" onClick={clear}>
                  Clear filters
                </button>
              )}
              <a className="btn btn-wa" href={waLink(GENERAL_MSG)} target="_blank" rel="noopener" onClick={() => trackWhatsApp('empty-grid')}>
                <WaIcon size={18} /> Ask on WhatsApp
              </a>
            </div>
          </div>
        ) : (
          <div className="piece-grid shop-grid">
            {status === 'loading' && <CardSkeletons n={8} />}
            {visible.map((p, i) => (
              <ProductCard key={p.id} product={p} eager={i < 4} />
            ))}
          </div>
        )}
      </div>

      {status === 'ready' && visible.length < 4 && (current || filters.q) && (
        <ProductRow title="Also in the shop" products={others.filter((o) => !visible.includes(o))} />
      )}
    </Page>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  if (options.length < 2 && !value) return null;
  return (
    <select className={`sort-select${value ? ' is-set' : ''}`} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{label}: any</option>
      {options.map(([k, text]) => (
        <option key={k} value={k}>
          {text}
        </option>
      ))}
    </select>
  );
}

const ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', 'Free size', 'Unstitched'];
/** Letters first in their usual order, then numbers. */
function bySize(a: string, b: string): number {
  const rank = (s: string) => (ORDER.includes(s) ? ORDER.indexOf(s) : /^\d+$/.test(s) ? 100 + Number(s) : 90);
  return rank(a) - rank(b);
}
