import { supabase } from '../supabase';
import { moveStockForOrder } from './stockService';
import { stockKey } from './inventory';
import { env } from '../env';
import { httpError } from '../middleware/errorHandler';
import { notifyNewOrder, notifyOwner } from './pushService';
import * as rz from './razorpayService';
import {
  Order,
  OrderInput,
  OrderItem,
  OrderStatus,
  Product,
  RETURN_WINDOW_DAYS,
  ReturnReason,
} from '../types';

const code = (order: Pick<Order, 'id'>) => order.id.slice(0, 8).toUpperCase();
const paise = (rupees: number) => Math.round(Number(rupees) * 100);

/** Fire-and-forget: a push failure must never affect an order. */
function safely(task: () => Promise<void>): void {
  try {
    void task().catch((err) => console.warn('Push notification failed:', err?.message ?? err));
  } catch (err) {
    console.warn('Push notification failed:', err);
  }
}

export function shippingFor(country: string): number {
  return country === 'IN' ? 0 : env.intlShippingFee;
}

/**
 * Create an order from a validated input. Prices come from the database,
 * not the client, and sold-out items are rejected. When the customer is
 * logged in, the order is linked to their account and their saved delivery
 * details are refreshed for next time. Manual orders (owner recording a sale
 * that already happened) skip stock checks and start out confirmed.
 *
 * Online orders start as 'awaiting_payment' and only become a real new order
 * (and alert the owner) once Razorpay confirms the payment.
 */
export async function createOrder(
  input: OrderInput,
  userId?: string,
  opts?: { manual?: boolean },
): Promise<Order> {
  const manual = opts?.manual ?? false;
  const ids = input.items.map((i) => i.product_id);

  const { data, error } = await supabase.from('products').select('*').in('id', ids);
  if (error) throw error;
  const products = (data ?? []) as Product[];

  const items: OrderItem[] = input.items.map((i) => {
    const product = products.find((p) => p.id === i.product_id);
    if (!product) throw httpError(400, 'One of the items is no longer available');
    if (!manual) {
      // Hidden after the customer put it in their bag.
      if (product.listed === false) throw httpError(400, `"${product.name}" is no longer available`);
      const soldOutSizes = product.sold_out_sizes ?? [];
      const sizes = product.sizes ?? [];
      const everySizeOut = sizes.length > 0 && sizes.every((s) => soldOutSizes.includes(s));
      if (product.sold_out || everySizeOut)
        throw httpError(400, `"${product.name}" has just sold out`);
      if (i.size && soldOutSizes.includes(i.size))
        throw httpError(400, `"${product.name}" in size ${i.size} has just sold out`);
      const key = stockKey(product, i.size);
      const left = key ? product.stock?.[key] ?? 0 : null;
      if (left !== null && left < i.qty)
        throw httpError(400, `Only ${left} left of "${product.name}"${i.size ? ` in size ${i.size}` : ''}`);
    }
    const item: OrderItem = {
      product_id: product.id,
      name: product.name,
      price: Number(product.price),
      qty: i.qty,
    };
    if (i.size) item.size = i.size;
    return item;
  });

  const shipping = manual ? 0 : shippingFor(input.country);
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0) + shipping;
  const online = input.payment_method === 'online';

  const row: Record<string, unknown> = {
    customer_name: input.customer_name,
    phone: input.phone,
    address: input.address,
    note: input.note ?? '',
    items,
    total,
    shipping,
    country: input.country,
    payment_method: input.payment_method,
    payment_status: online ? 'pending' : 'unpaid',
    status: manual ? 'confirmed' : online ? 'awaiting_payment' : 'pending',
  };
  if (userId) row.user_id = userId;

  const { data: created, error: insertError } = await supabase
    .from('orders')
    .insert(row)
    .select()
    .single();
  if (insertError) throw insertError;
  const order = created as Order;

  // Cash-on-delivery orders alert the owner now; online ones once paid.
  if (!manual && !online) safely(() => notifyNewOrder(order));
  // A real sale takes its pieces off the stock counts (online orders: once paid).
  if (manual || !online) await moveStockForOrder(order, 'take');

  if (userId) {
    // Best-effort: a failed profile save must never fail the order itself.
    const { error: profileError } = await supabase.from('profiles').upsert({
      user_id: userId,
      updated_at: new Date().toISOString(),
      full_name: input.customer_name,
      phone: input.phone,
      address: input.address,
    });
    if (profileError) console.warn('Could not save profile:', profileError.message);
  }

  return order;
}

export async function getOrder(id: string): Promise<Order> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw httpError(404, 'Order not found');
  const { data, error } = await supabase.from('orders').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw httpError(404, 'Order not found');
  return data as Order;
}

async function patchOrder(id: string, patch: Record<string, unknown>): Promise<Order> {
  const { data, error } = await supabase.from('orders').update(patch).eq('id', id).select().single();
  if (error) throw error;
  return data as Order;
}

/** What Razorpay Checkout needs in the browser to take the payment. */
export interface CheckoutPayload {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; contact: string };
  notes: Record<string, string>;
}

/**
 * Get (or create, once) the Razorpay order behind a Numera order. One Razorpay
 * order accepts any number of attempts until one succeeds, so a failed or
 * abandoned payment can simply be retried with the same payload.
 */
export async function startPayment(orderId: string): Promise<{ order: Order; checkout: CheckoutPayload }> {
  let order = await getOrder(orderId);
  if (order.payment_method !== 'online') throw httpError(400, 'This order is cash on delivery.');
  if (order.payment_status === 'paid') throw httpError(409, 'This order is already paid. Shukriya!');
  if (order.status === 'cancelled') throw httpError(409, 'This order was cancelled.');

  if (!order.razorpay_order_id) {
    const rzOrder = await rz.createOrder(paise(order.total), `numera_${code(order)}`, {
      numera_order_id: order.id,
      customer: order.customer_name.slice(0, 200),
    });
    order = await patchOrder(order.id, { razorpay_order_id: rzOrder.id, payment_status: 'pending' });
  }

  const contact = order.phone.startsWith('+') ? order.phone : `+91${order.phone}`;
  return {
    order,
    checkout: {
      key: env.razorpayKeyId,
      order_id: order.razorpay_order_id!,
      amount: paise(order.total),
      currency: 'INR',
      name: 'Numera',
      description: `Order #${code(order)}`,
      prefill: { name: order.customer_name, contact },
      notes: { numera_order_id: order.id },
    },
  };
}

/**
 * Mark an order paid — idempotent, so the checkout callback, the webhook and
 * the background check can all race safely. Only the call that actually flips
 * the status alerts the owner.
 */
async function markPaid(order: Order, payment: rz.RzPayment): Promise<Order> {
  if (payment.order_id !== order.razorpay_order_id) throw httpError(400, 'Payment does not match this order');
  if (payment.amount < paise(order.total)) throw httpError(400, 'Payment amount does not match the order');

  let settled = payment;
  if (payment.status === 'authorized') settled = await rz.capturePayment(payment.id, payment.amount);
  if (settled.status !== 'captured') return order;

  const { data, error } = await supabase
    .from('orders')
    .update({
      payment_status: 'paid',
      razorpay_payment_id: settled.id,
      paid_at: new Date().toISOString(),
      // Paid → a normal new order the owner confirms and ships.
      ...(order.status === 'awaiting_payment' ? { status: 'pending' } : {}),
    })
    .eq('id', order.id)
    .neq('payment_status', 'paid')
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) return getOrder(order.id); // someone else already marked it paid

  const paid = data as Order;
  await moveStockForOrder(paid, 'take');
  safely(() => notifyNewOrder(paid));
  return paid;
}

/** Browser callback after Razorpay Checkout succeeds. The signature proves it came from Razorpay. */
export async function verifyPayment(
  orderId: string,
  body: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string },
): Promise<Order> {
  const order = await getOrder(orderId);
  if (order.payment_status === 'paid') return order;
  const rzOrderId = body.razorpay_order_id ?? '';
  const paymentId = body.razorpay_payment_id ?? '';
  if (!order.razorpay_order_id || rzOrderId !== order.razorpay_order_id)
    throw httpError(400, 'Payment does not match this order');
  if (!rz.isValidCheckoutSignature(rzOrderId, paymentId, body.razorpay_signature ?? ''))
    throw httpError(400, 'Could not verify the payment. If money was deducted, it will be confirmed automatically in a few minutes.');
  return markPaid(order, await rz.getPayment(paymentId));
}

/**
 * Ask Razorpay directly whether an unpaid online order has been paid. Covers
 * the customer whose phone dropped right after paying: the next time anyone
 * looks at the order, it settles.
 */
export async function syncPayment(order: Order): Promise<Order> {
  if (
    !rz.isRazorpayEnabled ||
    order.payment_method !== 'online' ||
    order.payment_status === 'paid' ||
    order.payment_status === 'refunded' ||
    !order.razorpay_order_id
  )
    return order;
  try {
    const payments = await rz.orderPayments(order.razorpay_order_id);
    const good =
      payments.find((p) => p.status === 'captured') ?? payments.find((p) => p.status === 'authorized');
    if (good) return await markPaid(order, good);
    if (payments.length > 0 && payments.every((p) => p.status === 'failed') && order.payment_status !== 'failed')
      return await patchOrder(order.id, { payment_status: 'failed' });
  } catch (err) {
    console.warn(`[razorpay] sync for #${code(order)} failed:`, (err as Error).message);
  }
  return order;
}

/** Razorpay webhook events (payment.captured, order.paid, refund.processed). */
export async function handleWebhook(event: {
  event?: string;
  payload?: {
    payment?: { entity?: rz.RzPayment };
    refund?: { entity?: rz.RzRefund };
  };
}): Promise<void> {
  const payment = event.payload?.payment?.entity;
  if (!payment?.order_id) return;
  const { data } = await supabase
    .from('orders')
    .select('*')
    .eq('razorpay_order_id', payment.order_id)
    .maybeSingle();
  if (!data) return;
  const order = data as Order;

  if (event.event === 'payment.captured' || event.event === 'order.paid' || event.event === 'payment.authorized') {
    await markPaid(order, payment);
  } else if (event.event === 'payment.failed' && order.payment_status === 'pending') {
    await patchOrder(order.id, { payment_status: 'failed' });
  } else if (event.event === 'refund.processed' && order.payment_status !== 'refunded') {
    const refund = event.payload?.refund?.entity;
    if (refund && refund.amount >= paise(order.total))
      await patchOrder(order.id, { payment_status: 'refunded', refunded_at: new Date().toISOString() });
  }
}

/** The customer gave up on paying online — keep the order as cash on delivery (India only). */
export async function switchToCod(orderId: string): Promise<Order> {
  const order = await syncPayment(await getOrder(orderId));
  if (order.payment_status === 'paid') return order;
  if (order.status !== 'awaiting_payment') throw httpError(409, 'This order can no longer be changed.');
  if (order.country !== 'IN') throw httpError(400, 'Cash on delivery is only available in India.');
  const updated = await patchOrder(order.id, {
    payment_method: 'cod',
    payment_status: 'unpaid',
    status: 'pending',
  });
  await moveStockForOrder(updated, 'take');
  safely(() => notifyNewOrder(updated));
  return updated;
}

/** Safe subset for anyone holding the order link (guests included). */
export function publicView(order: Order) {
  return {
    id: order.id,
    created_at: order.created_at,
    customer_name: order.customer_name.split(' ')[0],
    items: order.items,
    total: order.total,
    shipping: order.shipping,
    country: order.country,
    status: order.status,
    payment_method: order.payment_method,
    payment_status: order.payment_status,
    delivered_at: order.delivered_at,
    return_status: order.return_status,
    return_reason: order.return_reason,
    refunded_at: order.refunded_at,
    return_eligible: returnEligible(order),
  };
}

export function returnDeadline(order: Order): Date | null {
  if (order.status !== 'delivered') return null;
  const from = new Date(order.delivered_at ?? order.created_at);
  return new Date(from.getTime() + RETURN_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

export function returnEligible(order: Order): boolean {
  const deadline = returnDeadline(order);
  return Boolean(deadline && !order.return_status && Date.now() <= deadline.getTime());
}

/** Phones are stored as 10 digits (India) or +countrycode digits (abroad). */
function samePhone(stored: string, given: string): boolean {
  const digits = (v: string) => v.replace(/[^\d]/g, '');
  const a = digits(stored);
  const b = digits(given).replace(/^(91|0)(?=\d{10}$)/, '');
  return a.length >= 7 && (a === b || (b.length >= 10 && a.endsWith(b)));
}

/** The order whose number (first 8 characters of its id) and phone both match. */
export async function findOrderId(code: string, phone: string): Promise<string> {
  const { data, error } = await supabase
    .from('orders')
    .select('id, phone')
    .gte('id', `${code}-0000-0000-0000-000000000000`)
    .lte('id', `${code}-ffff-ffff-ffff-ffffffffffff`)
    .limit(5);
  if (error) throw error;
  const match = (data ?? []).find((o) => samePhone(o.phone as string, phone));
  // One answer for both mistakes, so a stranger learns nothing about real order numbers.
  if (!match) throw httpError(404, 'We could not find an order with that number and mobile. Please check both.');
  return match.id as string;
}

export async function requestReturn(
  orderId: string,
  who: { userId?: string; phone?: string },
  reason: ReturnReason,
  note: string,
): Promise<Order> {
  const order = await getOrder(orderId);
  const owns = (who.userId && order.user_id === who.userId) || (who.phone && samePhone(order.phone, who.phone));
  if (!owns) throw httpError(403, 'Please enter the mobile number you ordered with.');
  if (order.return_status) throw httpError(409, 'A return is already requested for this order.');
  if (order.status !== 'delivered') throw httpError(400, 'Returns open once the order is delivered.');
  if (!returnEligible(order))
    throw httpError(400, `Returns are accepted within ${RETURN_WINDOW_DAYS} days of delivery, and this order is past that.`);

  const updated = await patchOrder(order.id, {
    return_status: 'requested',
    return_reason: reason,
    return_note: note,
    return_requested_at: new Date().toISOString(),
  });
  safely(() =>
    notifyOwner({
      title: `Return requested - #${code(order)}`,
      body: `${order.customer_name}: ${note || reason}`,
      url: '/admin',
    }),
  );
  return updated;
}

export async function decideReturn(orderId: string, decision: 'approve' | 'reject'): Promise<Order> {
  const order = await getOrder(orderId);
  if (order.return_status !== 'requested') throw httpError(409, 'There is no open return request on this order.');
  return patchOrder(order.id, { return_status: decision === 'approve' ? 'approved' : 'rejected' });
}

/**
 * Refund an order. Online payments go back to the customer's card/UPI through
 * Razorpay; cash-on-delivery refunds are paid by the owner (UPI/bank) and only
 * recorded here.
 */
export async function refundOrder(orderId: string, amountRupees?: number): Promise<Order> {
  const order = await syncPayment(await getOrder(orderId));
  if (order.payment_status === 'refunded' || order.return_status === 'refunded')
    throw httpError(409, 'This order is already refunded.');
  const amount = amountRupees && amountRupees > 0 ? Math.min(amountRupees, Number(order.total)) : Number(order.total);
  const now = new Date().toISOString();
  const returnPatch = order.return_status ? { return_status: 'refunded' } : {};

  if (order.payment_method === 'online') {
    if (order.payment_status !== 'paid' || !order.razorpay_payment_id)
      throw httpError(400, 'This order was not paid online, so there is nothing to refund through Razorpay.');
    const refund = await rz.refundPayment(order.razorpay_payment_id, paise(amount), {
      numera_order_id: order.id,
    });
    return patchOrder(order.id, {
      payment_status: 'refunded',
      refund_id: refund.id,
      refunded_at: now,
      ...returnPatch,
    });
  }
  return patchOrder(order.id, { payment_status: 'refunded', refunded_at: now, ...returnPatch });
}

export async function listOrdersForUser(userId: string): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return settleRecent((data ?? []) as Order[]);
}

export async function listOrders(): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return settleRecent((data ?? []) as Order[]);
}

/** Check Razorpay for the few most recent unpaid online orders (last 3 days). */
async function settleRecent(orders: Order[]): Promise<Order[]> {
  const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const unsettled = orders
    .filter(
      (o) =>
        o.payment_method === 'online' &&
        (o.payment_status === 'pending' || o.payment_status === 'failed') &&
        new Date(o.created_at).getTime() > cutoff,
    )
    .slice(0, 8);
  if (unsettled.length === 0) return orders;
  const synced = await Promise.all(unsettled.map((o) => syncPayment(o)));
  const byId = new Map(synced.map((o) => [o.id, o]));
  return orders.map((o) => byId.get(o.id) ?? o);
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  const patch: Record<string, unknown> = { status };
  if (status === 'delivered') patch.delivered_at = new Date().toISOString();
  const { data, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw httpError(404, 'Order not found');
  const order = data as Order;
  // A cancelled order puts its pieces back on the shelf (only if it took them).
  if (status === 'cancelled') await moveStockForOrder(order, 'return');
  return order;
}
