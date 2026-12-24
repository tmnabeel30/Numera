import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/meta';
import { useCatalog } from '../lib/useCatalog';
import { sortProducts } from '../lib/filters';
import { galleryOf } from '../lib/product';
import Page from '../components/Page';
import ProductRow from '../components/ProductRow';

export default function NotFound() {
  const { products } = useCatalog();
  usePageMeta('Page not found | Numera', 'This page does not exist.', undefined, true);
  return (
    <Page>
      <div className="wrap plain-main">
        <div className="shop-empty">
          <h1>We can't find that page</h1>
          <p>The link may be old or mistyped. Search from the top of the page, or start with the collection.</p>
          <div>
            <Link className="btn btn-gold" to="/shop">
              Shop the collection
            </Link>
            <Link className="btn btn-outline-dark" to="/">
              Go to the home page
            </Link>
          </div>
        </div>
      </div>
      <ProductRow
        title="In the shop now"
        products={sortProducts(products.filter((p) => !p.sold_out && galleryOf(p).length > 0), 'recommended').slice(0, 4)}
      />
    </Page>
  );
}
