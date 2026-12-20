import { PublicOrder, ReturnReason, ReturnStatus } from '../types';

export const inr = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  damaged: 'Damaged or defective piece',
  not_as_shown: 'Does not look like the photos',
  wrong_item: 'Wrong or mismatched product / size',
};

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  requested: 'Return requested',
  approved: 'Return approved',
  rejected: 'Return declined',
  refunded: 'Refunded',
};

/** One line on how the order is paid, for customers. */
export function paymentLine(o: Pick<PublicOrder, 'payment_method' | 'payment_status' | 'status'>): string {
  if (o.payment_status === 'refunded') return 'Refunded';
  if (o.payment_method === 'online') {
    if (o.payment_status === 'paid') return 'Paid online';
    return 'Payment not completed';
  }
  return o.status === 'delivered' ? 'Paid on delivery' : 'Pay on delivery';
}
