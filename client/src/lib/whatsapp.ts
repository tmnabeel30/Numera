import { config } from '../config';
import { Order, Product } from '../types';

export function waLink(message: string): string {
  return `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export const GENERAL_MSG =
  'Assalamu alaikum! I saw your website and would like to know more about your collection.';

export const VIDEO_CALL_MSG =
  "Assalamu alaikum! I'd like to book a video call to see your collection.\n\n" +
  'Occasion (shaadi / walima / Eid / everyday): \n' +
  'Looking for (lehenga / suit / abaya): \n' +
  'Budget: \n' +
  'Good time for the call: ';

/** wa.me link with no number: lets the customer pick a chat or group to forward to. */
export function waShareLink(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function siteLink(path = '', source = 'wa-share'): string {
  const base = config.siteUrl || window.location.origin;
  const sep = path.includes('?') ? '&' : '?';
  return `${base}${path}${sep}utm_source=${source}`;
}

export function shareStoreMsg(): string {
  return (
    'Have a look at Numera, Batla House: bridal lehengas, Pakistani suits and abayas. ' +
    'Pay on delivery, with free delivery in Delhi 👇\n' +
    siteLink('/')
  );
}

export function productMsg(p: Product): string {
  return (
    "Assalamu alaikum! I'm interested in this from the Numera website:\n\n" +
    `🛍️ ${p.name}\n` +
    `💰 ₹${Number(p.price).toLocaleString('en-IN')}\n\n` +
    'Is it available?'
  );
}

export function soldOutMsg(p: Product): string {
  return `Assalamu alaikum! I liked "${p.name}" on the Numera website but it shows sold out. Do you have anything similar?`;
}

const orderLink = (order: Order) => `${config.siteUrl || window.location.origin}/order/${order.id}`;

/** Short, human-friendly order reference shown to customers and the owner. */
export function orderCode(order: Order): string {
  return order.id.slice(0, 8).toUpperCase();
}

/** Owner → customer status update, opened prefilled after a status change. */
export function statusMsg(order: Order, status: 'confirmed' | 'delivered'): string {
  const code = orderCode(order);
  if (status === 'confirmed') {
    return (
      `Assalamu alaikum ${order.customer_name}! ` +
      `Your Numera order #${code} (₹${Number(order.total).toLocaleString('en-IN')}) is confirmed. ` +
      (order.payment_status === 'paid'
        ? 'It is paid - we will deliver it to you soon. Shukriya!'
        : 'We will deliver it to you soon, and you pay on delivery. Shukriya!') +
      `\n\nTrack it here: ${orderLink(order)}`
    );
  }
  return (
    `Assalamu alaikum ${order.customer_name}! ` +
    `Your Numera order #${code} has been delivered. ` +
    'We hope you love it. Shukriya for shopping with Numera!\n\n' +
    `Tell others how it is: ${orderLink(order)}`
  );
}

export function orderMsg(order: Order): string {
  const lines = order.items.map(
    (i) =>
      `• ${i.name}${i.size ? ` (${i.size})` : ''} × ${i.qty} — ₹${(i.price * i.qty).toLocaleString('en-IN')}`,
  );
  return (
    'Assalamu alaikum! I just placed an order on the Numera website.\n\n' +
    `🧾 Order #${orderCode(order)}\n` +
    `${lines.join('\n')}\n` +
    `💰 Total: ₹${Number(order.total).toLocaleString('en-IN')} ${order.payment_status === 'paid' ? '(paid online)' : '(pay on delivery)'}\n\n` +
    `📍 ${order.address}\n` +
    `— ${order.customer_name}\n\n` +
    `Track it here: ${orderLink(order)}`
  );
}
