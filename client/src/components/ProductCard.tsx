import { Link } from 'react-router-dom';
import { Product } from '../types';
import { categoryLabel } from '../lib/catalog';
import { galleryOf, onSale, allSizesOut, percentOff } from '../lib/product';
import HeartButton from './HeartButton';
import Photo from './Photo';

export default function ProductCard({ product: p, eager }: { product: Product; eager?: boolean }) {
  const [cover, second] = galleryOf(p);
  const out = p.sold_out || allSizesOut(p);
  const sizes = '(min-width: 1020px) 280px, (min-width: 700px) 31vw, 46vw';

  return (
    <article className={`piece${out ? ' is-out' : ''}`}>
      <Link className="piece-link" to={`/p/${p.id}`}>
        <div className="piece-frame">
          {cover ? (
            <>
              <Photo src={cover} alt={p.name} sizes={sizes} eager={eager} />
              {second && (
                <span className="piece-second" aria-hidden="true">
                  <Photo src={second} alt="" sizes={sizes} />
                </span>
              )}
            </>
          ) : (
            <div className="card-placeholder">
              <span className="urdu">نمیرا</span>
              <small>Photo coming soon</small>
            </div>
          )}
          {out ? (
            <span className="piece-flag is-out">Sold out</span>
          ) : onSale(p) ? (
            <span className="piece-flag">{percentOff(p)}% off</span>
          ) : null}
        </div>
        <span className="piece-type">{categoryLabel(p.category)}</span>
        <h3 className="piece-name">{p.name}</h3>
        <span className="piece-price">
          ₹{Number(p.price).toLocaleString('en-IN')}
          {onSale(p) && <s>₹{Number(p.original_price).toLocaleString('en-IN')}</s>}
        </span>
      </Link>
      <HeartButton product={p} />
    </article>
  );
}
