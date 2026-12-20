import { CheckoutPayload } from '../types';

/** Razorpay Checkout (https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/). */

interface RazorpayResult {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', cb: (res: { error?: { description?: string } }) => void): void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loading = null;
        reject(new Error('Could not load the payment window. Check your internet and try again.'));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** Thrown when the customer closes the payment window without paying. */
export class PaymentCancelled extends Error {
  constructor(public lastError?: string) {
    super(lastError || 'Payment was not completed.');
  }
}

/**
 * Open Razorpay Checkout. Resolves with the signed result on success; rejects
 * with PaymentCancelled when the window is closed. A failed attempt keeps the
 * window open so the customer can try another method (UPI, card, netbanking).
 */
export async function openCheckout(
  payload: CheckoutPayload,
  extra?: { email?: string },
): Promise<RazorpayResult> {
  await loadScript();
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error('Could not load the payment window. Please try again.');

  return new Promise<RazorpayResult>((resolve, reject) => {
    let lastError = '';
    const rzp = new Razorpay({
      key: payload.key,
      order_id: payload.order_id,
      amount: payload.amount,
      currency: payload.currency,
      name: payload.name,
      description: payload.description,
      prefill: { ...payload.prefill, ...(extra?.email ? { email: extra.email } : {}) },
      notes: payload.notes,
      theme: { color: '#122a26' },
      retry: { enabled: true },
      handler: (res: RazorpayResult) => resolve(res),
      modal: {
        confirm_close: true,
        ondismiss: () => reject(new PaymentCancelled(lastError)),
      },
    });
    rzp.on('payment.failed', (res) => {
      lastError = res.error?.description ?? 'The payment failed.';
    });
    rzp.open();
  });
}
