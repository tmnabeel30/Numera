import { Link } from 'react-router-dom';
import { config } from '../config';
import { waLink, GENERAL_MSG, VIDEO_CALL_MSG, shareStoreMsg, waShareLink } from '../lib/whatsapp';
import { shownTypes, HOME_TITLE, HOME_DESCRIPTION } from '../lib/catalog';
import { usePageMeta } from '../lib/meta';
import { trackWhatsApp } from '../lib/track';
import { galleryOf } from '../lib/product';
import { sortProducts } from '../lib/filters';
import { useReviews } from '../lib/reviews';
import { recentIds } from '../lib/recent';
import { LOOKS, CATEGORY_ART, HERO_ART, lookMsg } from '../lib/lookbook';
import { useCatalog } from '../lib/useCatalog';
import { Product } from '../types';
import Page from '../components/Page';
import Photo from '../components/Photo';
import ProductCard from '../components/ProductCard';
import ProductRow from '../components/ProductRow';
import CardSkeletons from '../components/CardSkeletons';
import ReviewCard from '../components/ReviewCard';
import WaIcon from '../components/WaIcon';

const wa = (where: string) => () => trackWhatsApp(where);

export default function Home() {
  const { products, status } = useCatalog();
  const reviews = useReviews(undefined, 6);
  usePageMeta(HOME_TITLE, HOME_DESCRIPTION);

  const count = (key: string) => products.filter((p) => p.category === key && !p.sold_out).length;
  const types = shownTypes(products);
  const cover = (key: string) => {
    const inCat = products.filter((p) => p.category === key && galleryOf(p)[0]);
    const pick = inCat.find((p) => p.featured && !p.sold_out) ?? inCat.find((p) => !p.sold_out) ?? inCat[0];
    return pick && galleryOf(pick)[0];
  };

  const ready = products.filter((p) => !p.sold_out && galleryOf(p).length > 0);
  const latest = sortProducts(ready, 'new').slice(0, 8);
  const viewed = recentIds()
    .map((id) => ready.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 6);
  const videoCall = waLink(VIDEO_CALL_MSG);

  return (
    <Page ribbon>
      <section className="home-hero">
        <img className="home-hero-photo" src={HERO_ART} alt="" fetchPriority="high" />
        <div className="wrap">
          <div className="home-hero-text">
            <h1>
              Dressed for every <em>shaadi</em>, every <em>Eid</em>.
            </h1>
            <p>
              Pakistani suits, ghararas and abayas, picked by hand in Batla House. Pay online or when it
              reaches your door.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-gold" to="/shop">
                Shop the collection
              </Link>
              <a className="btn btn-outline" href={videoCall} target="_blank" rel="noopener" onClick={wa('hero-video')}>
                See it on a video call
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="promises" aria-label="Why shop with us">
        <ul className="wrap">
          <li>
            <b>Pay your way</b>
            <span>UPI, cards or cash on delivery</span>
          </li>
          <li>
            <b>Free delivery in Delhi</b>
            <span>Courier across India and abroad</span>
          </li>
          <li>
            <b>7-day returns</b>
            <span>If it is damaged or not as shown</span>
          </li>
          <li>
            <b>A real shop</b>
            <span>Sultanate Plaza, Batla House</span>
          </li>
        </ul>
      </section>

      <section className="section types" id="occasions">
        <div className="wrap">
          <h2 className="section-title">What are you dressing for?</h2>
          {/* A new order starts a new row: otherwise the browser stays snapped to the tile that moved. */}
          <div className="type-row" key={types.map((c) => c.key).join()}>
            {types.map((c) => {
              const src = cover(c.key);
              const n = count(c.key);
              return (
                <Link key={c.key} to={`/${c.slug}`} className="type-tile">
                  <span className="type-arch">
                    {src ? (
                      <Photo src={src} alt="" sizes="(min-width: 700px) 200px, 38vw" />
                    ) : (
                      <img src={CATEGORY_ART[c.key] ?? HERO_ART} alt="" loading="lazy" />
                    )}
                  </span>
                  <b>{c.plural}</b>
                  <small>{status === 'ready' ? (n > 0 ? `${n} ${n === 1 ? 'piece' : 'pieces'}` : 'Ask us in store') : ' '}</small>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section new-in" id="collection">
        <div className="wrap">
          <div className="row-head">
            <h2 className="section-title">New in store</h2>
            <Link className="text-link" to="/shop?sort=new">
              See everything
            </Link>
          </div>
          {status === 'error' && (
            <p className="grid-empty">
              Could not load the collection right now. Please refresh, or message us on WhatsApp and we'll send
              you pictures directly.
            </p>
          )}
          <div className="piece-grid">
            {status === 'loading' && <CardSkeletons n={8} />}
            {latest.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>

      <section className="section video-shop">
        <div className="wrap video-grid">
          <div>
            <h2 className="section-title">Can't come to Batla House? We'll bring the shop to your phone.</h2>
            <p>
              Book a free WhatsApp video call. We'll show you the pieces you like up close: the fabric, the
              embroidery, how it falls. Bring your mother, sister or the whole bridal party onto the call.
            </p>
          </div>
          <div className="video-card">
            <ol className="video-steps">
              <li>
                <span>
                  <b>Message us</b> with the occasion and your budget
                </span>
              </li>
              <li>
                <span>
                  <b>Pick a time</b> that suits you
                </span>
              </li>
              <li>
                <span>
                  <b>See it live</b>, choose, and pay online or on delivery
                </span>
              </li>
            </ol>
            <a className="btn btn-wa" href={videoCall} target="_blank" rel="noopener" onClick={wa('video-section')}>
              <WaIcon size={18} /> Book my video call
            </a>
          </div>
        </div>
      </section>

      {reviews.length > 0 && (
        <section className="wrap reviews">
          <h2 className="section-title">What our buyers say</h2>
          <div className="review-grid">
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r}>
                <Link to={`/p/${r.product_id}`}>See the piece</Link>
              </ReviewCard>
            ))}
          </div>
        </section>
      )}

      <section className="section lookbook" id="lookbook">
        <div className="wrap">
          <h2 className="section-title">Looks for the shaadi season</h2>
          <p className="lookbook-intro">
            Like a look? Tap it and send it to us on WhatsApp. We'll show you the pieces we have that come
            closest.
          </p>
          <div className="look-row">
            {LOOKS.map((l) => (
              <a key={l.src} className="look" href={waLink(lookMsg(l))} target="_blank" rel="noopener" onClick={wa('lookbook')}>
                <img src={l.src} alt={l.title} loading="lazy" />
                <span className="look-text">
                  <b>{l.title}</b>
                  <small>{l.note}</small>
                </span>
              </a>
            ))}
          </div>
          <p className="lookbook-note">
            Lookbook photos are computer-made styling ideas, not pieces for sale. Everything in the shop has its
            own page and price.
          </p>
        </div>
      </section>

      {viewed.length > 1 && <ProductRow title="You looked at" products={viewed} />}

      <section className="section visit" id="visit">
        <div className="wrap visit-grid">
          <div>
            <h2 className="section-title">Come and feel the fabric yourself</h2>
            <p>
              Drop in to try before you buy, or message us for more pictures, sizes and prices of anything you
              like.
            </p>
            <div className="visit-actions">
              <a className="btn btn-gold" href={config.mapsUrl} target="_blank" rel="noopener">
                Get directions
              </a>
              <a className="btn btn-outline" href={waLink(GENERAL_MSG)} target="_blank" rel="noopener" onClick={wa('visit')}>
                Message us
              </a>
            </div>
          </div>
          <div className="visit-card">
            <div className="visit-row">
              <b>Address</b>
              <span>{config.shopAddress}</span>
            </div>
            <div className="visit-row">
              <b>Timings</b>
              <span>{config.shopHours}</span>
            </div>
            <div className="visit-row">
              <b>Choosing with family?</b>
              <span>
                <a href={waShareLink(shareStoreMsg())} target="_blank" rel="noopener" onClick={wa('share-store')}>
                  Send Numera to your family group
                </a>
                {config.referralOffer && <> · {config.referralOffer}</>}
              </span>
            </div>
            {config.whatsappChannelUrl && (
              <a className="visit-review" href={config.whatsappChannelUrl} target="_blank" rel="noopener" onClick={wa('channel')}>
                Get new arrivals on our WhatsApp channel
              </a>
            )}
            {config.reviewUrl && (
              <a className="visit-review" href={config.reviewUrl} target="_blank" rel="noopener">
                Shopped with us? Leave a Google review
              </a>
            )}
          </div>
        </div>
      </section>
    </Page>
  );
}
