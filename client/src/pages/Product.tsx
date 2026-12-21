import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Product } from '../types';
import { categoryLabel } from '../lib/catalog';
import { usePageMeta } from '../lib/meta';
import { trackViewItem, trackAddToCart, trackWhatsApp } from '../lib/track';
import { cachedProduct, fetchProduct } from '../lib/productFeed';
import { config } from '../config';
import { waLink, productMsg, soldOutMsg } from '../lib/whatsapp';
import { galleryOf, sizesOf, onSale, sizeOut, allSizesOut } from '../lib/product';
import { useCart, MAX_QTY } from '../lib/cart';
import { useToast } from '../components/Toast';
import AccountButton from '../components/AccountButton';
import BagButton from '../components/BagButton';
import ImageLightbox from '../components/ImageLightbox';
import ShareButton from '../components/ShareButton';
import WaIcon from '../components/WaIcon';


export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const { add, openCart } = useCart();
  const toast = useToast();
  const [product, setProduct] = useState<Product | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [qty, setQty] = useState(1);
  const [size, setSize] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [sizeHint, setSizeHint] = useState(false);
  const [lightbox, setLightbox] = useState(false);

  useEffect(() => {
    if (!id) return;
    // A piece already in the saved catalogue shows at once; fresh data follows.
    const saved = cachedProduct(id);
    setStatus(saved ? 'ready' : 'loading');
    setProduct(saved);
    setQty(1);
    setSize(null);
    setPhotoIndex(0);
    setSizeHint(false);
    setLightbox(false);
    let live = true;
    fetchProduct(id)
      .then((p) => {
        if (!live) return;
        setProduct(p);
        setStatus('ready');
      })
      .catch(() => {
        if (live && !saved) setStatus('missing');
      });
    return () => {
      live = false;
    };
  }, [id]);

  usePageMeta(
    product ? `${product.name} | ${categoryLabel(product.category)} in Delhi | Numera` : 'Numera',
    product
      ? `${product.name}, ₹${Number(product.price).toLocaleString('en-IN')}. ${
          (product.description ?? '').trim().slice(0, 110) || categoryLabel(product.category)
        } Pay on delivery, with free delivery across Delhi. Numera, Batla House.`
      : 'Numera, Batla House, Delhi',
    product ? galleryOf(product)[0] : undefined,
  );

  useEffect(() => {
    if (product)
      trackViewItem({ id: product.id, name: product.name, price: Number(product.price), category: product.category });
  }, [product]);

  const photos = product ? galleryOf(product) : [];
  const sizes = product ? sizesOf(product) : [];
  const allOut = product ? allSizesOut(product) : false;
  const out = product ? product.sold_out || allOut : false;
  const waHref = product ? waLink(out ? soldOutMsg(product) : productMsg(product)) : '';

  function addToBag() {
    if (!product) return;
    if (sizes.length > 0 && !size) {
      setSizeHint(true);
      return;
    }
    add(product, qty, size ?? undefined);
    trackAddToCart({ id: product.id, name: product.name, price: Number(product.price), qty });
    toast(`Added "${product.name}" to your bag`);
    openCart();
  }

  return (
    <>
      <header className="site-header">
        <div className="wrap">
          <Link className="brand" to="/">
            Numera<small>Batla House · Delhi</small>
          </Link>
          <nav className="header-nav">
            <AccountButton />
            <BagButton />
          </nav>
        </div>
      </header>

      <main className="wrap product-wrap">
        {status === 'loading' && (
          <div className="product-layout" aria-hidden="true">
            <div className="product-photo skeleton" />
            <div className="product-info">
              <div className="skeleton skeleton-line short" />
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line short" />
            </div>
          </div>
        )}

        {status === 'missing' && (
          <section className="checkout-panel checkout-empty">
            <h1>This piece is no longer available</h1>
            <p>
              It may have just sold — new pieces arrive regularly, or message us on WhatsApp and we
              will find you something similar.
            </p>
            <Link className="btn btn-gold" to="/">
              Back to the collection
            </Link>
          </section>
        )}

        {status === 'ready' && product && (
          <div className="product-layout">
            <div className="product-gallery">
              <div className="product-photo">
                {photos.length > 0 ? (
                  <button
                    className="img-zoom"
                    onClick={() => setLightbox(true)}
                    aria-label="View photo full screen"
                  >
                    <img src={photos[photoIndex] ?? photos[0]} alt={product.name} />
                  </button>
                ) : (
                  <div className="card-placeholder">
                    <span className="urdu">نمیرا</span>
                    <small>Photo coming soon</small>
                  </div>
                )}
              </div>
              {photos.length > 1 && (
                <div className="product-thumbs" role="group" aria-label="More photos">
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

            <div className="product-info">
              <p className="modal-cat">{categoryLabel(product.category)}</p>
              <h1 className="modal-name">{product.name}</h1>
              <p className={`modal-price${product.sold_out ? ' is-soldout' : ''}`}>
                ₹{Number(product.price).toLocaleString('en-IN')}
                {onSale(product) && !product.sold_out && (
                  <s className="modal-old-price">
                    ₹{Number(product.original_price).toLocaleString('en-IN')}
                  </s>
                )}
                {out && <span className="soldout-note">Sold out</span>}
              </p>
              <p className="modal-desc">
                {product.description ||
                  'Message us on WhatsApp for fabric details, sizes and more photos.'}
              </p>
              <div className="modal-actions">
                {!product.sold_out && sizes.length > 0 && (
                  <div className="modal-sizes">
                    <span className="modal-qty-label">
                      Size{sizeHint && !size ? <em className="size-hint"> — please pick one</em> : ''}
                    </span>
                    <div className="filters">
                      {sizes.map((s) => {
                        const isOut = sizeOut(product, s);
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
                      <button
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        aria-label="Decrease"
                      >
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
                <ShareButton product={product} />
                <a className="btn btn-wa" href={waHref} target="_blank" rel="noopener" onClick={() => trackWhatsApp("product")}>
                  <WaIcon size={18} />
                  {out ? 'Ask about similar pieces' : 'Ask a question on WhatsApp'}
                </a>
              </div>
              <p className="modal-delivery">{config.deliveryNote} · Pay online or on delivery · 7-day returns</p>
            </div>
          </div>
        )}
      </main>

      {lightbox && product && photos.length > 0 && (
        <ImageLightbox
          src={photos[photoIndex] ?? photos[0]}
          alt={product.name}
          onClose={() => setLightbox(false)}
        />
      )}
    </>
  );
}
