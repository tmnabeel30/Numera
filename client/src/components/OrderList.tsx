import { useState } from 'react';
import { Order, OrderStatus } from '../types';
import { api } from '../lib/api';
import { orderCode, statusMsg } from '../lib/whatsapp';

const inr = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'New',
  confirmed: 'Confirmed',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const NEXT_ACTIONS: Record<OrderStatus, { to: OrderStatus; label: string }[]> = {
  pending: [
    { to: 'confirmed', label: 'Confirm' },
    { to: 'cancelled', label: 'Cancel' },
  ],
  confirmed: [
    { to: 'delivered', label: 'Mark delivered' },
    { to: 'cancelled', label: 'Cancel' },
  ],
  delivered: [],
  cancelled: [{ to: 'pending', label: 'Reopen' }],
};

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Escape one CSV field, guarding against spreadsheet formula injection. */
function csvField(value: string): string {
  let v = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(v)) v = `"${v.replace(/"/g, '""')}"`;
  return v;
}

function ordersToCsv(orders: Order[]): string {
  const rows = orders.map((o) => [
    orderCode(o),
    new Date(o.created_at).toLocaleString('en-IN'),
    STATUS_LABELS[o.status],
    o.customer_name,
    o.phone,
    o.address,
    o.items.map((i) => `${i.name}${i.size ? ` (${i.size})` : ''} x ${i.qty}`).join(' | '),
    String(o.total),
  ]);
  // BOM so Excel detects UTF-8 (names and items can be non-ASCII).
  return (
    '\uFEFF' +
    [['Order', 'Date', 'Status', 'Name', 'Phone', 'Address', 'Items', 'Total'], ...rows]
      .map((r) => r.map(csvField).join(','))
      .join('\r\n')
  );
}

export default function OrderList({
  orders,
  onChanged,
}: {
  orders: Order[];
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function setStatus(order: Order, status: OrderStatus) {
    if (status === 'cancelled' && !confirm(`Cancel order #${orderCode(order)}?`)) return;
    setBusy(order.id);
    setError('');
    // Open the tab synchronously inside the click gesture — Safari blocks
    // window.open after an await — then point it at WhatsApp once saved.
    const notify = status === 'confirmed' || status === 'delivered';
    const waTab = notify ? window.open('', '_blank') : null;
    try {
      await api.updateOrderStatus(order.id, status);
      if (notify) {
        const waUrl = `https://wa.me/91${order.phone}?text=${encodeURIComponent(statusMsg(order, status))}`;
        if (waTab) waTab.location.href = waUrl;
        else window.open(waUrl, '_blank');
      }
      onChanged();
    } catch (err) {
      waTab?.close();
      setError(err instanceof Error ? err.message : 'Could not update the order');
    } finally {
      setBusy(null);
    }
  }

  function downloadCsv() {
    const blob = new Blob([ordersToCsv(orders)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `numera-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const open = orders.filter((o) => o.status === 'pending' || o.status === 'confirmed');
  const closed = orders.filter((o) => o.status === 'delivered' || o.status === 'cancelled');

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>
          Orders <span className="count">({open.length} open)</span>
        </h2>
        {orders.length > 0 && (
          <button className="chip-btn" onClick={downloadCsv}>
            Download CSV
          </button>
        )}
      </div>
      <p className="hint">
        New orders appear here the moment a customer checks out. Confirming or delivering an order
        opens WhatsApp with a ready message for the customer.
      </p>
      {error && <p className="form-error">{error}</p>}
      <div className="item-list">
        {orders.length === 0 && <p className="hint">No orders yet — they will show up here.</p>}
        {[...open, ...closed].map((o) => (
          <div key={o.id} className={`order-card status-${o.status}`}>
            <div className="order-top">
              <b>#{orderCode(o)}</b>
              <span className={`status-badge status-${o.status}`}>{STATUS_LABELS[o.status]}</span>
              <span className="order-when">{when(o.created_at)}</span>
            </div>
            <div className="order-customer">
              <b>{o.customer_name}</b> ·{' '}
              <a href={`tel:+91${o.phone}`}>{o.phone}</a> ·{' '}
              <a
                href={`https://wa.me/91${o.phone}`}
                target="_blank"
                rel="noopener"
                className="order-wa"
              >
                WhatsApp
              </a>
            </div>
            <div className="order-address">{o.address}</div>
            {o.note && <div className="order-note">“{o.note}”</div>}
            <div className="order-items">
              {o.items.map((i) => (
                <div key={`${i.product_id}::${i.size ?? ''}`} className="order-item-row">
                  <span>
                    {i.name}
                    {i.size ? <b> · Size {i.size}</b> : ''} × {i.qty}
                  </span>
                  <span>{inr(i.price * i.qty)}</span>
                </div>
              ))}
              <div className="order-item-row order-total">
                <span>Total (pay on delivery)</span>
                <span>{inr(o.total)}</span>
              </div>
            </div>
            {NEXT_ACTIONS[o.status].length > 0 && (
              <div className="item-actions">
                {NEXT_ACTIONS[o.status].map((a) => (
                  <button
                    key={a.to}
                    className={`chip-btn${a.to === 'cancelled' ? ' danger' : ''}`}
                    disabled={busy === o.id}
                    onClick={() => setStatus(o, a.to)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
