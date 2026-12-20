import { useEffect, useState } from 'react';
import { Product } from '../types';
import { categoryLabel } from '../lib/catalog';
import { trackAddToCart, trackViewItem, trackWhatsApp } from '../lib/track';
import { config } from '../config';
import { waLink, productMsg, soldOutMsg } from '../lib/whatsapp';
import { galleryOf, sizesOf, onSale, sizeOut, allSizesOut } from '../lib/product';
import { useCart, MAX_QTY } from '../lib/cart';
import { useToast } from './Toast';
import ImageLightbox from './ImageLightbox';
import ShareButton from './ShareButton';
import WaIcon from './WaIcon';


export default function ProductModal({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const { add, openCart } = useCart();
  const toast = useToast();
  const [qty, setQty] = useState(1);
  const [size, setSize] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [sizeHint, setSizeHint] = useState(false);
  const [lightbox, setLightbox] = useState(false);

  useEffect(() => {
    if (!product) return;
    setQty(1);
    setSize(null);
    setPhotoIndex(0);
    setSizeHint(false);
    setLightbox(false);
    function onKey(e: KeyboardEvent) {
      // The lightbox claims Escape first (capture phase + preventDefault).
      if (e.key === 'Escape' && !e.defaultPrevented) onClose();
    }
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [product, onClose]);

  useEffect(() => {
    if (product)
      trackViewItem({ id: product.id, name: product.name, price: Number(product.price), category: product.category });
    // Track once per opened product, not on every parent re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  if (!product) return null;
  const p = product;
  const photos = galleryOf(p);
  const sizes = sizesOf(p);
  // Every size sold out reads the same as the whole piece being sold out.
  const out = p.sold_out || allSizesOut(p);
  const waHref = out ? waLink(soldOutMsg(p)) : waLink(productMsg(p));

  function addToBag() {
    if (sizes.length > 0 && !size) {
      setSizeHint(true);
      return;
    }
    add(p, qty, size ?? undefined);
    trackAddToCart({ id: p.id, name: p.name, price: Number(p.price), qty });
    toast(`Added "${p.name}" to your bag`);
    onClose();
    openCart();
  }

  return (
    <>
      <div
        className="modal is-open"
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="modal-panel">
          <button className="modal-close" aria-label="Close" onClick={onClose}>
            ✕
          </button>
          <div className="modal-body">
            <div className="modal-gallery">
              <div className="modal-img">
                {photos.length > 0 ? (
                  <button
                    className="img-zoom"
                    onClick={() => setLightbox(true)}
                    aria-label="View photo full screen"
                  >
                    <img src={photos[photoIndex] ?? photos[0]} alt={p.name} />
                  </button>
                ) : (
                  <div className="card-placeholder">
                    <span className="urdu">نمیرا</span>
                    <small>Photo coming soon</small>
                  </div>
                )}
              </div>
              {photos.length > 1 && (
                <div className="modal-thumbs" role="group" aria-label="More photos">
                  {photos.map((url, i) => (
                    <button
                      key={url}
                      className={`modal-thumb${i === photoIndex ? ' is-active' : ''}`}
                      onClick={() => setPhotoIndex(i)}
                      aria-label={`Photo ${i + 1}`}
                    >
                      <img src={url} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-info">
              <p className="modal-cat">{categoryLabel(p.category)}</p>
              <h3 className="modal-name">{p.name}</h3>
              <p className={`modal-price${p.sold_out ? ' is-soldout' : ''}`}>
                ₹{Number(p.price).toLocaleString('en-IN')}
                {onSale(p) && !p.sold_out && (
                  <s className="modal-old-price">
                    ₹{Number(p.original_price).toLocaleString('en-IN')}
                  </s>
                )}
                {out && <span className="soldout-note">Sold out</span>}
              </p>
              <p className="modal-desc">
                {p.description ||
                  'Message us on WhatsApp for fabric details, sizes and more photos.'}
              </p>
              <div className="modal-actions">
                {!p.sold_out && sizes.length > 0 && (
                  <div className="modal-sizes">
                    <span className="modal-qty-label">
                      Size{sizeHint && !size ? <em className="size-hint"> — please pick one</em> : ''}
                    </span>
                    <div className="filters">
                      {sizes.map((s) => {
                        const isOut = sizeOut(p, s);
                        return (
                          <button
                            key={s}
                            className={`chip${size === s ? ' is-active' : ''}${isOut ? ' is-out' : ''}`}
                            disabled={isOut}
                            onClick={() => {
                              setSize(s);
                              setSizeHint(false);
                            }}
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {!out && (
                  <div className="modal-qty-row">
                    <span className="modal-qty-label">Quantity</span>
                    <div className="qty-stepper" aria-label="Quantity">
                      <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease">
                        −
                      </button>
                      <span>{qty}</span>
                      <button
                        onClick={() => setQty((q) => Math.min(MAX_QTY, q + 1))}
                        aria-label="Increase"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}
                {!out && (
                  <button className="btn btn-gold" onClick={addToBag}>
                    Add to bag
                  </button>
                )}
                <ShareButton product={p} />
                <a className="btn btn-wa" href={waHref} target="_blank" rel="noopener" onClick={() => trackWhatsApp("product")}>
                  <WaIcon size={18} />
                  {out ? 'Ask about similar pieces' : 'Ask a question on WhatsApp'}
                </a>
              </div>
              <p className="modal-delivery">{config.deliveryNote} · Pay online or on delivery · 7-day returns</p>
            </div>
          </div>
        </div>
      </div>
      {lightbox && photos.length > 0 && (
        <ImageLightbox
          src={photos[photoIndex] ?? photos[0]}
          alt={p.name}
          onClose={() => setLightbox(false)}
        />
      )}
    </>
  );
}
