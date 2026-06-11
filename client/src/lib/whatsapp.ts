import { config } from '../config';
import { Order, Product } from '../types';

export function waLink(message: string): string {
  return `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export const GENERAL_MSG =
  'Assalamu alaikum! I saw your website and would like to know more about your collection.';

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
      'We will hand deliver it to you soon — pay on delivery. Shukriya!'
    );
  }
  return (
    `Assalamu alaikum ${order.customer_name}! ` +
    `Your Numera order #${code} has been delivered. ` +
    'We hope you love it — shukriya for shopping with Numera!'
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
    `💰 Total: ₹${Number(order.total).toLocaleString('en-IN')} (pay on delivery)\n\n` +
    `📍 ${order.address}\n` +
    `— ${order.customer_name}`
  );
}
