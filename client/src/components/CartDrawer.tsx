import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { useCart } from '../lib/cart';
import { lineOut } from '../lib/product';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function CartDrawer() {
  const { items, subtotal, hasSoldOut, isOpen, setQty, remove, closeCart } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeCart();
    }
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  return (
    <div
      className="drawer-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeCart();
      }}
    >
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Shopping bag">
        <div className="drawer-head">
          <h3>Your bag</h3>
          <button className="modal-close drawer-close" aria-label="Close bag" onClick={closeCart}>
            ✕
          </button>
        </div>

        {items.length === 0 ? (
          <div className="drawer-empty">
            <p>Your bag is empty.</p>
            <button
              className="btn btn-gold"
              onClick={() => {
                closeCart();
                navigate('/shop');
              }}
            >
              Browse the collection
            </button>
          </div>
        ) : (
          <>
            <div className="drawer-items">
              {items.map(({ product: p, qty, size }) => (
                <div key={`${p.id}::${size ?? ''}`} className="drawer-item">
                  {p.image_url ? (
                    <img className="drawer-thumb" src={p.image_url} alt="" loading="lazy" />
                  ) : (
                    <div className="drawer-thumb drawer-thumb-empty">N</div>
                  )}
                  <div className="drawer-item-info">
                    <Link className="drawer-item-name" to={`/p/${p.id}`} onClick={closeCart}>
                      {p.name}
                    </Link>
                    <div className="drawer-item-price">
                      {inr(Number(p.price))}
                      {size && <span className="drawer-item-size"> · Size {size}</span>}
                    </div>
                    {lineOut(p, size) && <p className="form-error">Sold out. Please remove it to go on.</p>}
                    <div className="drawer-item-row">
                      <div className="qty-stepper" aria-label={`Quantity of ${p.name}`}>
                        <button onClick={() => setQty(p.id, size, qty - 1)} aria-label="Decrease">
                          −
                        </button>
                        <span>{qty}</span>
                        <button onClick={() => setQty(p.id, size, qty + 1)} aria-label="Increase">
                          +
                        </button>
                      </div>
                      <button className="link-remove" onClick={() => remove(p.id, size)}>
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="drawer-foot">
              <div className="drawer-subtotal">
                <span>Subtotal</span>
                <b>{inr(subtotal)}</b>
              </div>
              <p className="drawer-note">Pay online or on delivery · Free delivery in Delhi · We ship worldwide</p>
              <button
                className="btn btn-gold drawer-checkout"
                disabled={hasSoldOut}
                onClick={() => {
                  closeCart();
                  navigate('/checkout');
                }}
              >
                Check out
              </button>
              <button className="link-btn drawer-continue" onClick={closeCart}>
                Continue shopping
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
