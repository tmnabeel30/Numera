/**
 * Marketing measurement:
 * - Remembers where a visitor came from (?utm_source=..., ?ref=..., or the referring site)
 *   so every order says which channel produced it, e.g. "Source: instagram / reel-dec".
 * - Sends events to Google Analytics 4 and the Meta Pixel when their IDs are set
 *   (VITE_GA_ID, VITE_META_PIXEL_ID). With no IDs set, nothing third-party loads.
 */

const SOURCE_KEY = 'numera-source';

type Gtag = (...args: unknown[]) => void;
type Fbq = ((...args: unknown[]) => void) & { callMethod?: unknown; queue?: unknown[] };
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const GA_ID = import.meta.env.VITE_GA_ID as string | undefined;
const PIXEL_ID = import.meta.env.VITE_META_PIXEL_ID as string | undefined;

function loadScript(src: string) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

/** Call once at startup. */
export function initTracking() {
  captureSource();

  if (GA_ID) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // GA expects the real `arguments` object.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { send_page_view: false });
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`);
  }

  if (PIXEL_ID) {
    const fbq = ((...args: unknown[]) => {
      if (typeof fbq.callMethod === 'function') (fbq.callMethod as Fbq)(...args);
      else fbq.queue!.push(args);
    }) as Fbq;
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = fbq;
    (fbq as unknown as Record<string, unknown>).loaded = true;
    (fbq as unknown as Record<string, unknown>).version = '2.0';
    fbq('init', PIXEL_ID);
    loadScript('https://connect.facebook.net/en_US/fbevents.js');
  }
}

function captureSource() {
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = params.get('utm_source') || params.get('ref') || params.get('src');
    if (utm) {
      const campaign = params.get('utm_campaign');
      localStorage.setItem(SOURCE_KEY, campaign ? `${utm} / ${campaign}` : utm);
      return;
    }
    if (!localStorage.getItem(SOURCE_KEY) && document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host && host !== window.location.hostname) localStorage.setItem(SOURCE_KEY, host);
    }
  } catch {
    /* tracking must never break the shop */
  }
}

/** Where this visitor first came from, or '' if unknown/direct. */
export function getSource(): string {
  try {
    return localStorage.getItem(SOURCE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function trackPageView(path: string) {
  window.gtag?.('event', 'page_view', { page_path: path, page_location: window.location.href });
  window.fbq?.('track', 'PageView');
}

type Item = { id: string; name: string; price: number; qty?: number; category?: string };

export function trackViewItem(item: Item) {
  window.gtag?.('event', 'view_item', {
    currency: 'INR',
    value: item.price,
    items: [{ item_id: item.id, item_name: item.name, item_category: item.category, price: item.price }],
  });
  window.fbq?.('track', 'ViewContent', {
    content_ids: [item.id],
    content_name: item.name,
    content_type: 'product',
    value: item.price,
    currency: 'INR',
  });
}

export function trackAddToCart(item: Item) {
  const qty = item.qty ?? 1;
  window.gtag?.('event', 'add_to_cart', {
    currency: 'INR',
    value: item.price * qty,
    items: [{ item_id: item.id, item_name: item.name, price: item.price, quantity: qty }],
  });
  window.fbq?.('track', 'AddToCart', {
    content_ids: [item.id],
    content_type: 'product',
    value: item.price * qty,
    currency: 'INR',
  });
}

export function trackPurchase(orderId: string, total: number, items: Item[]) {
  window.gtag?.('event', 'purchase', {
    transaction_id: orderId,
    currency: 'INR',
    value: total,
    items: items.map((i) => ({ item_id: i.id, item_name: i.name, price: i.price, quantity: i.qty })),
  });
  window.fbq?.('track', 'Purchase', {
    value: total,
    currency: 'INR',
    content_ids: items.map((i) => i.id),
    content_type: 'product',
  });
}

/** WhatsApp is the main sales channel here, so a chat tap counts as a lead. */
export function trackWhatsApp(where: string) {
  window.gtag?.('event', 'generate_lead', { method: 'whatsapp', location: where });
  window.fbq?.('track', 'Contact', { content_name: where });
}
