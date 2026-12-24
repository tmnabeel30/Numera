import { Product } from '../types';
import { useWishlist } from '../lib/wishlist';
import { useToast } from './Toast';
import { HeartIcon } from './Icons';

export default function HeartButton({ product, label }: { product: Product; label?: boolean }) {
  const { has, toggle } = useWishlist();
  const toast = useToast();
  const saved = has(product.id);
  return (
    <button
      type="button"
      className={`${label ? 'share-btn heart-wide' : 'heart-btn'}${saved ? ' is-saved' : ''}`}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${product.name} from your wishlist` : `Save ${product.name} to your wishlist`}
      onClick={() => toast(toggle(product.id) ? 'Saved to your wishlist' : 'Removed from your wishlist')}
    >
      <HeartIcon filled={saved} />
      {label && (saved ? 'Saved' : 'Save')}
    </button>
  );
}
