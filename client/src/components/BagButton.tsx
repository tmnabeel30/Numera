import { useCart } from '../lib/cart';

export default function BagButton() {
  const { count, openCart } = useCart();
  return (
    <button className="bag-btn" onClick={openCart} aria-label={`Open bag, ${count} items`}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 7h12l1 14H5L6 7z" />
        <path d="M9 10V6a3 3 0 0 1 6 0v4" />
      </svg>
      <span className="bag-label">Bag</span>
      {count > 0 && <span className="bag-count">{count}</span>}
    </button>
  );
}
