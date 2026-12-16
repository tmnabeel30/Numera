import { Product } from '../types';
import { categoryLabel } from '../lib/catalog';
import { trackAddToCart } from '../lib/track';
import { galleryOf, sizesOf, onSale, allSizesOut } from '../lib/product';
import { useCart } from '../lib/cart';
import { useToast } from './Toast';


export default function ProductCard({
  product,
  onOpen,
}: {
  product: Product;
  onOpen: (p: Product) => void;
}) {
  const p = product;
  const { add } = useCart();
  const toast = useToast();
  const cover = galleryOf(p)[0];
  const hasSizes = sizesOf(p).length > 0;
  const allOut = allSizesOut(p);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen(p);
    }
  }

  function quickAdd() {
    // Sized (or size-sold-out) items need the detail view first.
    if (hasSizes || allOut) {
      onOpen(p);
      return;
    }
    add(p);
    trackAddToCart({ id: p.id, name: p.name, price: Number(p.price) });
    toast(`Added "${p.name}" to your bag`);
  }

  return (
    <article className="card">
      <div
        className="card-frame"
        role="button"
        tabIndex={0}
        aria-label={`${p.name}, view details`}
        onClick={() => onOpen(p)}
        onKeyDown={onKey}
      >
        {cover ? (
          <img src={cover} alt={p.name} loading="lazy" />
        ) : (
          <div className="card-placeholder">
            <span className="urdu">نمیرا</span>
            <small>Photo coming soon</small>
          </div>
        )}
        <span className="card-tag">{categoryLabel(p.category)}</span>
        {onSale(p) && !p.sold_out && <span className="card-sale">Sale</span>}
        {p.featured && !p.sold_out && <span className="card-featured">✦ Featured</span>}
        {p.sold_out && (
          <div className="card-soldout">
            <span>Sold out</span>
          </div>
        )}
      </div>
      <div className="card-info">
        <div className="card-name">{p.name}</div>
        <div className="card-price">
          ₹{Number(p.price).toLocaleString('en-IN')}
          {onSale(p) && (
            <s className="card-old-price">₹{Number(p.original_price).toLocaleString('en-IN')}</s>
          )}
        </div>
        <button className="card-add" disabled={p.sold_out} onClick={quickAdd}>
          {p.sold_out ? 'Sold out' : allOut ? 'View details' : hasSizes ? 'Choose size' : 'Add to bag'}
        </button>
      </div>
    </article>
  );
}
