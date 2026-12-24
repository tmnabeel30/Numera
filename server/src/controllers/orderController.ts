import { Request, Response, NextFunction } from 'express';
import * as service from '../services/orderService';
import { reviewedPieces } from '../services/reviewService';
import { isRazorpayEnabled, isValidWebhookSignature } from '../services/razorpayService';
import { httpError } from '../middleware/errorHandler';
import { UserRequest } from '../middleware/requireUser';
import { env } from '../env';
import { OrderInput, OrderStatus, PaymentMethod, RETURN_REASONS, ReturnReason } from '../types';

const STATUSES: OrderStatus[] = ['awaiting_payment', 'pending', 'confirmed', 'delivered', 'cancelled'];
const MAX_QTY = 20;

/**
 * India: optional +91/91/0 prefix, then 10 digits starting 6–9 (stored as 10 digits).
 * Abroad: country code + number, 8–15 digits (stored as +digits).
 */
function normalizePhone(raw: unknown, country: string): string {
  const text = String(raw ?? '').trim();
  const digits = text.replace(/[^\d]/g, '');
  if (country === 'IN') {
    const local = digits.replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(local)) throw httpError(400, 'Enter a valid 10-digit mobile number');
    return local;
  }
  const intl = digits.replace(/^00/, '');
  if (intl.length < 8 || intl.length > 15)
    throw httpError(400, 'Enter your phone number with country code, e.g. +971 50 123 4567');
  return `+${intl}`;
}

function validate(body: Record<string, unknown>, opts?: { manual?: boolean }): OrderInput {
  const name = typeof body.customer_name === 'string' ? body.customer_name.trim() : '';
  if (!name) throw httpError(400, 'Name is required');
  if (name.length > 80) throw httpError(400, 'Name is too long');

  const country =
    typeof body.country === 'string' && /^[A-Z]{2}$/.test(body.country.trim().toUpperCase())
      ? body.country.trim().toUpperCase()
      : 'IN';

  const payment_method: PaymentMethod = body.payment_method === 'online' && !opts?.manual ? 'online' : 'cod';
  if (payment_method === 'online' && !isRazorpayEnabled)
    throw httpError(503, 'Online payment is not available right now - please choose cash on delivery.');
  if (country !== 'IN' && payment_method === 'cod' && !opts?.manual)
    throw httpError(400, 'Orders outside India are paid online - cash on delivery is only available in India.');

  const phone = normalizePhone(body.phone, country);

  const address = typeof body.address === 'string' ? body.address.trim() : '';
  if (!opts?.manual && address.length < 10) throw httpError(400, 'Please give a full delivery address');
  if (address.length > 500) throw httpError(400, 'Address is too long');

  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';

  if (!Array.isArray(body.items) || body.items.length === 0)
    throw httpError(400, 'Your bag is empty');
  if (body.items.length > 30) throw httpError(400, 'Too many items in one order');

  const items = (body.items as Record<string, unknown>[]).map((i) => {
    const product_id = typeof i.product_id === 'string' ? i.product_id : '';
    const qty = Number(i.qty);
    const size = typeof i.size === 'string' ? i.size.trim().slice(0, 30) : undefined;
    if (!product_id) throw httpError(400, 'Invalid item in bag');
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY)
      throw httpError(400, `Quantity must be between 1 and ${MAX_QTY}`);
    return size ? { product_id, qty, size } : { product_id, qty };
  });

  return { customer_name: name, phone, address, note, items, country, payment_method };
}

/** Public: is online payment on, and what does shipping abroad cost? */
export function paymentConfig(_req: Request, res: Response): void {
  res.json({
    online: isRazorpayEnabled,
    key_id: isRazorpayEnabled ? env.razorpayKeyId : null,
    intl_shipping: env.intlShippingFee,
  });
}

/**
 * Place an order. Cash on delivery: done. Online: the order is saved first, then
 * Razorpay Checkout details come back so the browser can take the payment.
 */
export async function create(req: UserRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = validate(req.body ?? {});
    const order = await service.createOrder(input, req.userId);
    if (input.payment_method !== 'online') {
      res.status(201).json({ order });
      return;
    }
    try {
      const { order: withPayment, checkout } = await service.startPayment(order.id);
      res.status(201).json({ order: withPayment, checkout });
    } catch (err) {
      // The order is saved; the customer can retry payment or switch to COD from its page.
      console.error('[razorpay] could not start payment:', (err as Error).message);
      res.status(201).json({ order, checkout: null, payment_error: (err as Error).message });
    }
  } catch (err) {
    next(err);
  }
}

/** Owner records an order taken over the phone or in the shop. */
export async function createManual(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = validate(req.body ?? {}, { manual: true });
    res.status(201).json(await service.createOrder(input, undefined, { manual: true }));
  } catch (err) {
    next(err);
  }
}

/** Public order status by its (unguessable) id — for guests and the post-payment screen. */
export async function status(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const order = await service.syncPayment(await service.getOrder(req.params.id));
    const reviewed = order.status === 'delivered' ? await reviewedPieces(order.id) : [];
    res.json({ ...service.publicView(order), reviewed });
  } catch (err) {
    next(err);
  }
}

/** Order number + the phone it was placed with → the order's own link. */
export async function track(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const code = String(req.body?.code ?? '').replace(/[^0-9a-f]/gi, '').toLowerCase();
    const phone = String(req.body?.phone ?? '');
    if (code.length !== 8) throw httpError(400, 'The order number has 8 letters and digits, like 1A2B3C4D.');
    if (phone.replace(/[^\d]/g, '').length < 8) throw httpError(400, 'Please enter the mobile number you ordered with.');
    res.json({ id: await service.findOrderId(code, phone) });
  } catch (err) {
    next(err);
  }
}

/** Start (or retry) the online payment for an order. */
export async function pay(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const synced = await service.syncPayment(await service.getOrder(req.params.id));
    if (synced.payment_status === 'paid') {
      res.json({ order: service.publicView(synced), checkout: null });
      return;
    }
    const { order, checkout } = await service.startPayment(req.params.id);
    res.json({ order: service.publicView(order), checkout });
  } catch (err) {
    next(err);
  }
}

export async function verify(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const order = await service.verifyPayment(req.params.id, req.body ?? {});
    res.json(service.publicView(order));
  } catch (err) {
    next(err);
  }
}

export async function cod(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(service.publicView(await service.switchToCod(req.params.id)));
  } catch (err) {
    next(err);
  }
}

export async function requestReturn(req: UserRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const reason = req.body?.reason as ReturnReason;
    if (!RETURN_REASONS.includes(reason)) throw httpError(400, 'Please pick a reason for the return.');
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
    if (note.length < 10) throw httpError(400, 'Please tell us briefly what is wrong with the piece.');
    const phone = typeof req.body?.phone === 'string' ? req.body.phone : undefined;
    const order = await service.requestReturn(req.params.id, { userId: req.userId, phone }, reason, note);
    res.json(service.publicView(order));
  } catch (err) {
    next(err);
  }
}

export async function decideReturn(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const decision = req.body?.decision;
    if (decision !== 'approve' && decision !== 'reject') throw httpError(400, 'Decision must be approve or reject');
    res.json(await service.decideReturn(req.params.id, decision));
  } catch (err) {
    next(err);
  }
}

export async function refund(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const amount = req.body?.amount === undefined ? undefined : Number(req.body.amount);
    if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0))
      throw httpError(400, 'Refund amount must be a positive number');
    res.json(await service.refundOrder(req.params.id, amount));
  } catch (err) {
    next(err);
  }
}

/** Razorpay → us. Mounted with express.raw so the signature is checked on the exact bytes. */
export async function webhook(req: Request, res: Response): Promise<void> {
  const signature = String(req.headers['x-razorpay-signature'] ?? '');
  const raw = req.body as Buffer;
  if (!Buffer.isBuffer(raw) || !isValidWebhookSignature(raw, signature)) {
    res.status(400).json({ error: 'Invalid signature' });
    return;
  }
  try {
    await service.handleWebhook(JSON.parse(raw.toString('utf8')));
  } catch (err) {
    console.error('[razorpay] webhook handling failed:', (err as Error).message);
  }
  // Always 200 once verified — Razorpay retries otherwise, and the sync check covers any gap.
  res.json({ ok: true });
}

/** The logged-in customer's own orders. */
export async function mine(req: UserRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const orders = await service.listOrdersForUser(req.userId!);
    res.json(orders.map((o) => ({ ...o, return_eligible: service.returnEligible(o) })));
  } catch (err) {
    next(err);
  }
}

export async function list(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await service.listOrders());
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const status = req.body?.status as OrderStatus;
    if (!STATUSES.includes(status))
      throw httpError(400, `Status must be one of: ${STATUSES.join(', ')}`);
    res.json(await service.updateOrderStatus(req.params.id, status));
  } catch (err) {
    next(err);
  }
}
