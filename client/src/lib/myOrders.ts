const KEY = 'numera-orders';

export interface DeviceOrder {
  id: string;
  at: string;
  total: number;
}

/** Orders placed on this device, so a guest can find theirs again without an account. */
export function deviceOrders(): DeviceOrder[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((o) => typeof o?.id === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberOrder(order: { id: string; created_at?: string; total: number }): void {
  try {
    const entry = { id: order.id, at: order.created_at ?? new Date().toISOString(), total: Number(order.total) };
    const rest = deviceOrders().filter((o) => o.id !== order.id);
    localStorage.setItem(KEY, JSON.stringify([entry, ...rest].slice(0, 20)));
  } catch {
    /* a convenience only */
  }
}
