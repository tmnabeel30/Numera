import { Link } from 'react-router-dom';
import { Product } from '../types';
import { usePageMeta } from '../lib/meta';
import { useCatalog } from '../lib/useCatalog';
import { useWishlist } from '../lib/wishlist';
import CardSkeletons from '../components/CardSkeletons';
import Page from '../components/Page';
import ProductCard from '../components/ProductCard';

export default function Wishlist() {
  const { ids } = useWishlist();
  const { products, status } = useCatalog();
  usePageMeta('Wishlist | Numera', 'The pieces you saved at Numera.', undefined, true);
  const saved = ids.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));

  return (
    <Page className="wrap plain-main">
      <h1 className="section-title">Your wishlist</h1>
      {ids.length > 0 && status === 'loading' && (
        <div className="piece-grid">
          <CardSkeletons n={Math.min(4, ids.length)} />
        </div>
      )}
      {(ids.length === 0 || (status !== 'loading' && saved.length === 0)) && (
        <div className="shop-empty">
          <p>
            {status === 'error' && ids.length > 0
              ? 'Could not load your saved pieces right now. Please refresh.'
              : 'Nothing saved yet. Tap the heart on a piece to keep it here.'}
          </p>
          <div>
            <Link className="btn btn-gold" to="/shop">
              Shop the collection
            </Link>
          </div>
        </div>
      )}
      {saved.length > 0 && (
        <>
          <p className="plain-lead">Saved on this device, so you can come back to them.</p>
          <div className="piece-grid">
            {saved.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
