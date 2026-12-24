import { useState } from 'react';
import { deliveryFor } from '../lib/delivery';

const KEY = 'numera-pin';

export function savedPin(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberPin(pin: string): void {
  try {
    localStorage.setItem(KEY, pin);
  } catch {
    /* a convenience only */
  }
}

/** "When will it reach me?" by pincode. */
export default function PinCheck() {
  const [pin, setPin] = useState(savedPin);
  const result = deliveryFor(pin);
  return (
    <div className="pin-check">
      <label htmlFor="pin">Delivery to your pincode</label>
      <input
        id="pin"
        value={pin}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6);
          setPin(v);
          if (deliveryFor(v)) rememberPin(v);
        }}
        inputMode="numeric"
        autoComplete="postal-code"
        placeholder="6-digit pincode"
      />
      <p role="status">
        {result ? (
          <>
            <b>{result.title}.</b> {result.note}
          </>
        ) : pin.length === 6 ? (
          'That pincode does not look right.'
        ) : (
          'Free hand delivery in Delhi, courier across India, and we ship abroad too.'
        )}
      </p>
    </div>
  );
}
