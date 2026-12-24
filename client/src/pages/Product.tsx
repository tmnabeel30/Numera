import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Product } from '../types';
import { categoryInfo, categoryLabel } from '../lib/catalog';
import { usePageMeta } from '../lib/meta';
import { trackViewItem, trackAddToCart, trackWhatsApp } from '../lib/track';
import { cachedProduct, fetchProduct } from '../lib/productFeed';
import { waLink, productMsg, soldOutMsg } from '../lib/whatsapp';
import { galleryOf, sizesOf, onSale, sizeOut, lineOut, percentOff, stockLeft, pieceTitle, pieceDescription } from '../lib/product';
import { relatedTo } from '../lib/filters';
import { parseSpecs } from '../lib/specs';
import { recentIds, rememberViewed } from '../lib/recent';
import { averageOf, useReviews } from '../lib/reviews';
import { useCatalog } from '../lib/useCatalog';
import { useCart, maxFor } from '../lib/cart';
import Page from '../components/Page';
import Crumbs from '../components/Crumbs';
import Photo from '../components/Photo';
import HeartButton from '../components/HeartButton';
import ImageLightbox from '../components/ImageLightbox';
import JsonLd from '../components/JsonLd';
import PinCheck from '../components/PinCheck';
import ReviewCard from '../components/ReviewCard';
import Stars from '../components/Stars';
import ProductRow from '../components/ProductRow';
import ShareButton from '../components/ShareButton';
import { AbayaSizes, SuitSizes } from '../components/SizeGuide';
import WaIcon from '../components/WaIcon';

export default function ProductPage() {
  const { id = '' } = useParams<{ id: string }>();
  // A new piece starts with a clean page: size, quantity and photo all reset.
  return <ProductView key={id} id={id} />;
}

function ProductView({ id }: { id: string }) {
  const { items, add, openCart } = useCart();
  const { products } = useCatalog();
  const reviews = useReviews(id);
  const navigate = useNavigate();
  // A piece already in the saved catalogue shows at once; fresh data follows.
  const [product, setProduct] = useState<Product | null>(() => cachedProduct(id));
  const [missing, setMissing] = useState(false);
  const [seenBefore] = useState(() => recentIds().filter((x) => x !== id));
  const [qty, setQty] = useState(1);
  const [size, setSize] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [askSize, setAskSize] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [showBar, setShowBar] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const sizeBox = useRef<HTMLFieldSetElement>(null);
  const guideBox = useRef<HTMLDetailsElement>(null);
  const buyBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    fetchProduct(id)
      .then((p) => live && setProduct(p))
      // Gone for good only if the shop answers without it and we have no saved copy.
      .catch(() => live && setMissing(true));
    return () => {
      live = false;
    };
  }, [id]);

  const loadedId = product?.id;
  useEffect(() => {
    if (!product) return;
    rememberViewed(product.id);
    trackViewItem({ id: product.id, name: product.name, price: Number(product.price), category: product.category });
    // Once per piece, not again when fresh data replaces the saved copy.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedId]);

  // On a phone, a buy bar appears once the real buttons have scrolled away.
  useEffect(() => {
    const el = buyBox.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [loadedId]);

  const cat = product ? categoryInfo(product.category) : undefined;
  const photos = product ? galleryOf(product) : [];
  const specs = parseSpecs(product?.description);
  const price = product ? `₹${Number(product.price).toLocaleString('en-IN')}` : '';

  usePageMeta(
    product ? pieceTitle(product, categoryLabel(product.category)) : 'Numera',
    product ? pieceDescription(product, categoryLabel(product.category)) : 'Numera, Batla House, Delhi',
    photos[0],
    missing && !product,
  );

  if (!product) {
    return (
      <Page className="wrap product-main">
        {missing ? (
          <section className="shop-empty">
            <h1>This piece is no longer in the shop</h1>
            <p>It may have just sold. Have a look at what's new, or message us and we'll find something similar.</p>
            <div>
              <Link className="btn btn-gold" to="/shop">
                See what's in the shop
              </Link>
            </div>
          </section>
        ) : (
          <div className="product-cols" aria-hidden="true">
            <div className="product-shot skeleton" />
            <div>
              <div className="skeleton skeleton-line short" />
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line" />
            </div>
          </div>
        )}
      </Page>
    );
  }

  const p = product;
  const sizes = sizesOf(p);
  const out = lineOut(p);
  const left = stockLeft(p, size);
  const most = maxFor(p, size ?? undefined);
  const isAbaya = p.category === 'abaya';
  const byId = new Map(products.map((x) => [x.id, x]));
  const viewed = seenBefore
    .map((x) => byId.get(x))
    .filter((x): x is Product => Boolean(x) && galleryOf(x!).length > 0)
    .slice(0, 6);

  /** True when it is fine to go on; otherwise points at the size choice. */
  function sizeChosen(): boolean {
    if (sizes.length === 0 || size) return true;
    setAskSize(true);
    sizeBox.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return false;
  }

  function put() {
    add(p, qty, size ?? undefined);
    trackAddToCart({ id: p.id, name: p.name, price: Number(p.price), qty });
  }

  function addToBag() {
    if (!sizeChosen()) return;
    put();
    openCart();
  }

  function buyNow() {
    if (!sizeChosen()) return;
    // Pressing it twice must not order two.
    if (!items.some((i) => i.product.id === p.id && (i.size ?? '') === (size ?? ''))) put();
    navigate('/checkout');
  }

  function showPhoto(i: number) {
    setPhoto(i);
    const el = strip.current;
    el?.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  }

  return (
    <Page floating={false} className="product-main">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          sku: p.id,
          category: categoryLabel(p.category),
          description: p.description || p.name,
          ...(photos.length > 0 ? { image: photos } : {}),
          ...(reviews.length > 0
            ? {
                aggregateRating: { '@type': 'AggregateRating', ratingValue: averageOf(reviews), reviewCount: reviews.length },
                review: reviews.slice(0, 5).map((r) => ({
                  '@type': 'Review',
                  author: { '@type': 'Person', name: r.name },
                  datePublished: r.created_at.slice(0, 10),
                  reviewRating: { '@type': 'Rating', ratingValue: r.rating },
                  reviewBody: r.body,
                })),
              }
            : {}),
          offers: {
            '@type': 'Offer',
            url: `${window.location.origin}/p/${p.id}`,
            priceCurrency: 'INR',
            price: Number(p.price),
            availability: `https://schema.org/${out ? 'OutOfStock' : 'InStock'}`,
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@type': 'Organization', name: 'Numera' },
          },
        }}
      />
      <div className="wrap">
        <Crumbs items={[...(cat ? [{ label: cat.plural, to: `/${cat.slug}` }] : []), { label: p.name }]} />

        <div className="product-cols">
          <div className="product-media">
            {photos.length > 0 ? (
              <>
                <div
                  className="product-strip"
                  ref={strip}
                  onScroll={(e) => setPhoto(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
                >
                  {photos.map((url, i) => (
                    <button key={url} className="product-shot" onClick={() => setLightbox(true)} aria-label={`Photo ${i + 1} of ${photos.length}: view full screen`}>
                      <Photo src={url} alt={i === 0 ? p.name : `${p.name}, photo ${i + 1}`} sizes="(min-width: 860px) 560px, 100vw" eager={i === 0} />
                    </button>
                  ))}
                </div>
                {photos.length > 1 && (
                  <div className="product-thumb-row" role="group" aria-label="Photos">
                    {photos.map((url, i) => (
                      <button key={url} className={i === photo ? 'is-active' : ''} onClick={() => showPhoto(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={i === photo}>
                        <Photo src={url} alt="" sizes="72px" />
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="product-shot">
                <div className="card-placeholder">
                  <span className="urdu">نمیرا</span>
                  <small>Photo coming soon</small>
                </div>
              </div>
            )}
          </div>

          <div className="product-buy">
            <h1>{p.name}</h1>
            {reviews.length > 0 && (
              <a className="rating-line" href="#reviews">
                <Stars value={averageOf(reviews)} /> {averageOf(reviews)} · {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
              </a>
            )}
            <p className="product-price">
              <b>{price}</b>
              {onSale(p) && (
                <>
                  <s>₹{Number(p.original_price).toLocaleString('en-IN')}</s>
                  <span className="price-off">{percentOff(p)}% off</span>
                </>
              )}
            </p>
            <p className="product-tax">Free delivery in Delhi. Nothing is added at checkout in India.</p>

            {out ? (
              <div className="product-out">
                <b>Sold out</b>
                <p>Message us and we'll look for something similar.</p>
              </div>
            ) : (
              <>
                {sizes.length > 0 && (
                  <fieldset className="size-pick" ref={sizeBox}>
                    <legend>
                      Size{size ? `: ${size}` : ''} <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          const guide = guideBox.current;
                          if (!guide) return;
                          guide.open = true;
                          guide.scrollIntoView({ behavior: 'smooth' });
                        }}
                      >
                        Size guide
                      </button>
                    </legend>
                    <div className="filters">
                      {sizes.map((s) => {
                        const gone = sizeOut(p, s) || stockLeft(p, s) === 0;
                        return (
                          <button
                            key={s}
                            type="button"
                            className={`chip${size === s ? ' is-active' : ''}${gone ? ' is-out' : ''}`}
                            disabled={gone}
                            aria-pressed={size === s}
                            onClick={() => {
                              setSize(s);
                              setQty(1);
                              setAskSize(false);
                            }}
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                    {askSize && (
                      <p className="form-error" role="alert">
                        Please pick a size first.
                      </p>
                    )}
                  </fieldset>
                )}
                <div className="qty-row">
                  <span>Quantity</span>
                  <div className="qty-stepper">
                    <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="One less">
                      −
                    </button>
                    <span aria-live="polite">{qty}</span>
                    <button onClick={() => setQty((q) => Math.min(most, q + 1))} aria-label="One more">
                      +
                    </button>
                  </div>
                  {left !== null && left <= 3 && <em>Only {left} left</em>}
                </div>
              </>
            )}

            <div className="buy-actions" ref={buyBox}>
              {!out && (
                <>
                  <button className="btn btn-gold" onClick={addToBag}>
                    Add to bag
                  </button>
                  <button className="btn btn-dark" onClick={buyNow}>
                    Buy now
                  </button>
                </>
              )}
              <a className="btn btn-wa" href={waLink(out ? soldOutMsg(p) : productMsg(p))} target="_blank" rel="noopener" onClick={() => trackWhatsApp('product')}>
                <WaIcon size={18} /> {out ? 'Ask for something similar' : 'Ask about this piece'}
              </a>
              <div className="buy-extras">
                <HeartButton product={p} label />
                <ShareButton product={p} />
              </div>
            </div>

            <PinCheck />

            <div className="product-info-list">
              <details open>
                <summary>Details</summary>
                {specs.rows.length > 0 && (
                  <dl className="spec-list">
                    {specs.rows.map((r) => (
                      <div key={r.label}>
                        <dt>{r.label}</dt>
                        <dd>{r.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {specs.text && <p className="spec-text">{specs.text}</p>}
                {!p.description && <p>Message us on WhatsApp for the fabric, what's included and more photos.</p>}
              </details>
              <details ref={guideBox}>
                <summary>Size guide</summary>
                {isAbaya ? <AbayaSizes /> : <SuitSizes />}
                <p>
                  A general guide: each design is cut a little differently. Send us your measurements and we'll check
                  this piece for you. <Link to="/size-guide">How to measure</Link>
                </p>
              </details>
              <details>
                <summary>Delivery and payment</summary>
                <p>
                  Delhi: free hand delivery, usually 1-3 days after we confirm. Rest of India: courier, usually 4-7
                  working days after dispatch. Abroad: shipping is shown at checkout.
                </p>
                <p>Pay by UPI, card, netbanking or wallet, or on delivery anywhere in India.</p>
              </details>
              <details>
                <summary>Returns</summary>
                <p>
                  Damaged, not like the photos, or the wrong piece? Ask for a return within 7 days of delivery and it
                  costs you nothing. <Link to="/policies#returns">Read the return policy</Link>
                </p>
              </details>
              <details>
                <summary>About the photos</summary>
                <p>
                  Some photos show the piece on a computer-generated model to give you an idea of the fit. Want to see
                  the piece itself? Ask us for a video call.
                </p>
              </details>
            </div>
          </div>
        </div>
      </div>

      {reviews.length > 0 && (
        <section className="wrap reviews" id="reviews">
          <h2 className="section-title">Reviews from buyers</h2>
          <div className="review-grid">
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        </section>
      )}

      <ProductRow title="You may also like" products={relatedTo(p, products)} />
      {viewed.length > 0 && <ProductRow title="You looked at" products={viewed} />}

      {!out && (
        <div className={`buy-bar${showBar ? ' is-shown' : ''}`} aria-hidden={!showBar}>
          <span>
            <b>{price}</b>
            <small>{size ? `Size ${size}` : p.name}</small>
          </span>
          <button className="btn btn-gold" onClick={addToBag} tabIndex={showBar ? 0 : -1}>
            Add to bag
          </button>
        </div>
      )}

      {lightbox && photos.length > 0 && (
        <ImageLightbox src={photos[photo] ?? photos[0]} alt={p.name} onClose={() => setLightbox(false)} />
      )}
    </Page>
  );
}
