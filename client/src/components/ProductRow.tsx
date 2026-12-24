import { ReactNode } from 'react';
import { Product } from '../types';
import ProductCard from './ProductCard';

/** A titled row of pieces: swipes sideways on a phone, a grid on a computer. */
export default function ProductRow({ title, products, action }: { title: string; products: Product[]; action?: ReactNode }) {
  if (products.length === 0) return null;
  return (
    <section className="row-section">
      <div className="wrap">
        <div className="row-head">
          <h2 className="section-title">{title}</h2>
          {action}
        </div>
        <div className="piece-row">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </section>
  );
}
