import { Link } from 'react-router-dom';

/** Small row of policy links — checkout, footer and order pages. */
export default function PolicyLinks({ className = 'policy-links' }: { className?: string }) {
  return (
    <p className={className}>
      <Link to="/policies#returns">Returns &amp; refunds</Link>
      <Link to="/policies#shipping">Shipping</Link>
      <Link to="/policies#cancellation">Cancellation</Link>
      <Link to="/policies#privacy">Privacy</Link>
      <Link to="/policies#terms">Terms</Link>
      <Link to="/policies#contact">Contact</Link>
    </p>
  );
}
