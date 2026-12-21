import { CATEGORIES, categoryInfo, categoryLabel } from '../lib/catalog';
import { useMemo, useRef, useState } from 'react';
import { Product, Category } from '../types';
import { api } from '../lib/api';
import { galleryOf, sizesOf, onSale, sizeOut } from '../lib/product';
import { useToast } from './Toast';

type Filter = 'all' | Category;

export default function ItemList({
  products,
  onEdit,
  onDuplicate,
  onChanged,
}: {
  products: Product[];
  onEdit: (p: Product) => void;
  onDuplicate: (p: Product) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [ordered, setOrdered] = useState<Product[]>([]);
  const dragId = useRef<string | null>(null);
  const dragOver = useRef<string | null>(null);

  // Use local ordered state when available (after a drag), otherwise fall back to server order.
  const base = ordered.length === products.length ? ordered : products;
  const isFiltering = search.trim() !== '' || filter !== 'all';

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return base.filter(
      (p) =>
        (filter === 'all' || p.category === filter) &&
        (!q || p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q)),
    );
  }, [base, search, filter]);

  /** Every list action surfaces its failure — a silent no-op looks like a bug. */
  async function attempt(action: () => Promise<unknown>) {
    try {
      await action();
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save — check your internet and try again.');
    }
  }

  function onDragStart(id: string) {
    dragId.current = id;
  }

  function onDragEnter(id: string) {
    dragOver.current = id;
    if (!dragId.current || dragId.current === id) return;
    setOrdered((prev) => {
      const list = prev.length === products.length ? [...prev] : [...products];
      const from = list.findIndex((p) => p.id === dragId.current);
      const to = list.findIndex((p) => p.id === id);
      if (from === -1 || to === -1) return list;
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
      return list;
    });
  }

  async function onDragEnd() {
    dragId.current = null;
    dragOver.current = null;
    const list = ordered.length === products.length ? ordered : products;
    try {
      await api.reorderProducts(list.map((p) => p.id));
    } catch {
      toast('Could not save new order — please try again.');
      setOrdered([]);
    }
  }

  const toggleSold = (p: Product) => attempt(() => api.updateProduct(p.id, { sold_out: !p.sold_out }));

  const toggleFeatured = (p: Product) => attempt(() => api.updateProduct(p.id, { featured: !p.featured }));

  function toggleSizeStock(p: Product, size: string) {
    // Old rows may not have the column yet — treat missing as "all in stock".
    const current = Array.isArray(p.sold_out_sizes) ? p.sold_out_sizes : [];
    const next = current.includes(size) ? current.filter((s) => s !== size) : [...current, size];
    return attempt(() => api.updateProduct(p.id, { sold_out_sizes: next }));
  }

  function del(p: Product) {
    if (!confirm(`Delete "${p.name}" from the website? This cannot be undone.`)) return;
    void attempt(() => api.deleteProduct(p.id));
  }

  return (
    <section className="panel">
      <h2>
        Items on the website <span className="count">({products.length})</span>
      </h2>
      <p className="hint">
        Tap <b>Sold out</b> when something sells — it stays visible but customers can't order it.
        Tap a <b>size</b> below an item to mark just that size sold out. The <b>★</b> shows the item
        first on the website. <b>Duplicate</b> prefills the form with a similar item, so listing
        variations takes seconds. Drag the <b>⠿</b> handle to reorder items on the website.
      </p>

      {products.length > 4 && (
        <div className="admin-toolbar">
          <input
            type="search"
            className="admin-search"
            placeholder="Search your items…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search items"
          />
          <div className="filters">
            {(['all', ...CATEGORIES.filter((c) => c.main || products.some((p) => p.category === c.key)).map((c) => c.key)] as Filter[]).map((f) => (
              <button
                key={f}
                className={`chip${filter === f ? ' is-active' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f === 'all' ? 'All' : categoryInfo(f)?.plural ?? f}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="item-list">
        {products.length === 0 && (
          <p className="hint">No items yet — add your first one above. It appears on the website immediately.</p>
        )}
        {products.length > 0 && visible.length === 0 && (
          <p className="hint">
            {search.trim() ? `Nothing matches “${search}”.` : 'No items in this category yet.'}
          </p>
        )}
        {visible.map((p) => {
          const photos = galleryOf(p);
          const sizes = sizesOf(p);
          return (
            <div
              key={p.id}
              className={`item${p.sold_out ? ' is-soldout' : ''}`}
              draggable={!isFiltering}
              onDragStart={() => onDragStart(p.id)}
              onDragEnter={() => onDragEnter(p.id)}
              onDragOver={(e) => e.preventDefault()}
              onDragEnd={onDragEnd}
            >
              {!isFiltering && (
                <span className="drag-handle" title="Drag to reorder">⠿</span>
              )}
              {photos[0] ? (
                <img className="item-thumb" src={photos[0]} alt="" />
              ) : (
                <div className="item-thumb">N</div>
              )}
              <div>
                <div className="item-name">{p.name}</div>
                <div className="item-meta">
                  ₹{Number(p.price).toLocaleString('en-IN')}
                  {onSale(p) && (
                    <s className="item-old-price">
                      ₹{Number(p.original_price).toLocaleString('en-IN')}
                    </s>
                  )}{' '}
                  · {categoryLabel(p.category)}
                  {photos.length > 1 ? ` · ${photos.length} photos` : ''}
                  {p.sold_out ? ' · SOLD OUT' : ''}
                  {p.listed === false ? ' · HIDDEN FROM SHOP' : ''}
                  {p.stock && Object.keys(p.stock).length > 0
                    ? ` · ${Object.values(p.stock).reduce((a, n) => a + n, 0)} in stock`
                    : ''}
                </div>
                {sizes.length > 0 && (
                  <div className="item-sizes">
                    {sizes.map((s) => (
                      <button
                        key={s}
                        className={`size-stock-chip${sizeOut(p, s) ? ' is-out' : ''}`}
                        title={sizeOut(p, s) ? `${s} is sold out — tap to restock` : `Tap to mark ${s} sold out`}
                        onClick={() => toggleSizeStock(p, s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="item-actions">
                <button
                  className={`chip-btn${p.sold_out ? ' soldout-on' : ''}`}
                  onClick={() => toggleSold(p)}
                >
                  {p.sold_out ? 'Back in stock' : 'Sold out'}
                </button>
                <button
                  className={`chip-btn${p.featured ? ' featured-on' : ''}`}
                  title={p.featured ? 'Shown first on the website — tap to unfeature' : 'Show this item first on the website'}
                  onClick={() => toggleFeatured(p)}
                >
                  ★{p.featured ? ' Featured' : ''}
                </button>
                <button className="chip-btn" onClick={() => onEdit(p)}>
                  Edit
                </button>
                <button className="chip-btn" onClick={() => onDuplicate(p)}>
                  Duplicate
                </button>
                <button className="chip-btn danger" onClick={() => del(p)}>
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
