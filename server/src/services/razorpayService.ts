import crypto from 'crypto';
import { env } from '../env';
import { httpError } from '../middleware/errorHandler';

/**
 * Thin Razorpay REST client (https://razorpay.com/docs/api/). Plain fetch keeps
 * the server free of another dependency. Every amount here is in paise.
 */

export const isRazorpayEnabled = Boolean(env.razorpayKeyId && env.razorpayKeySecret);

const API = 'https://api.razorpay.com/v1';

export interface RzOrder {
  id: string;
  amount: number;
  amount_paid: number;
  currency: string;
  receipt: string;
  status: 'created' | 'attempted' | 'paid';
}

export interface RzPayment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  method: string;
  amount_refunded: number;
  international?: boolean;
  error_description?: string | null;
}

export interface RzRefund {
  id: string;
  payment_id: string;
  amount: number;
  status: 'pending' | 'processed' | 'failed';
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  if (!isRazorpayEnabled) throw httpError(503, 'Online payment is not set up yet - please choose cash on delivery.');
  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: { description?: string; code?: string };
  } & T;
  if (!res.ok) {
    const description = json.error?.description ?? `HTTP ${res.status}`;
    console.error(`[razorpay] ${method} ${path} failed: ${description}`);
    if (res.status === 401) throw httpError(502, 'Online payment is misconfigured - please choose cash on delivery.');
    throw httpError(502, `Payment provider error: ${description}`);
  }
  return json;
}

/** Razorpay wants a receipt of at most 40 characters. */
export function createOrder(
  amountPaise: number,
  receipt: string,
  notes: Record<string, string>,
): Promise<RzOrder> {
  return call<RzOrder>('POST', '/orders', {
    amount: amountPaise,
    currency: 'INR',
    receipt: receipt.slice(0, 40),
    notes,
  });
}

export async function orderPayments(rzOrderId: string): Promise<RzPayment[]> {
  const res = await call<{ items: RzPayment[] }>('GET', `/orders/${rzOrderId}/payments`);
  return res.items ?? [];
}

export function getPayment(paymentId: string): Promise<RzPayment> {
  return call<RzPayment>('GET', `/payments/${paymentId}`);
}

/** Accounts set to manual capture leave payments 'authorized' — capture them so they settle. */
export function capturePayment(paymentId: string, amountPaise: number): Promise<RzPayment> {
  return call<RzPayment>('POST', `/payments/${paymentId}/capture`, {
    amount: amountPaise,
    currency: 'INR',
  });
}

export function refundPayment(
  paymentId: string,
  amountPaise: number,
  notes: Record<string, string>,
): Promise<RzRefund> {
  return call<RzRefund>('POST', `/payments/${paymentId}/refund`, {
    amount: amountPaise,
    speed: 'normal',
    notes,
  });
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Checkout handler signature: HMAC-SHA256(order_id|payment_id) with the key secret. */
export function isValidCheckoutSignature(rzOrderId: string, paymentId: string, signature: string): boolean {
  if (!isRazorpayEnabled || !signature) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${rzOrderId}|${paymentId}`)
    .digest('hex');
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC-SHA256 of the raw request body with the webhook secret. */
export function isValidWebhookSignature(rawBody: Buffer, signature: string): boolean {
  if (!env.razorpayWebhookSecret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', env.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');
  return safeEqualHex(expected, signature);
}
