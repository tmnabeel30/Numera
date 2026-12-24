/** Delivery promise for a pincode. The times are the ones on the shipping policy page. */
export function deliveryFor(pin: string): { title: string; note: string } | null {
  if (!/^[1-9]\d{5}$/.test(pin)) return null;
  if (pin.startsWith('110'))
    return { title: 'Free hand delivery to you', note: 'Usually 1-3 days after we confirm your order.' };
  return { title: 'We deliver here by courier', note: 'Usually 4-7 working days after dispatch.' };
}
