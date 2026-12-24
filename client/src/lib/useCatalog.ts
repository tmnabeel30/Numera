import { useEffect, useState } from 'react';
import { Product } from '../types';
import { cachedProducts, fetchProducts } from './productFeed';

export type CatalogStatus = 'loading' | 'ready' | 'error';

/** The catalogue: the last visit's copy at once, fresh data a moment later. */
export function useCatalog(): { products: Product[]; status: CatalogStatus } {
  const [products, setProducts] = useState<Product[]>(() => cachedProducts() ?? []);
  const [status, setStatus] = useState<CatalogStatus>(() => (cachedProducts() ? 'ready' : 'loading'));

  useEffect(() => {
    let live = true;
    fetchProducts()
      .then((data) => {
        if (!live) return;
        setProducts(data);
        setStatus('ready');
      })
      // Keep showing the saved catalogue if the refresh fails; error only when there is none.
      .catch(() => live && setStatus((s) => (s === 'ready' ? s : 'error')));
    return () => {
      live = false;
    };
  }, []);

  return { products, status };
}
