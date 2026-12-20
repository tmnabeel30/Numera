import { useState } from 'react';
import { Order, OrderStatus } from '../types';
import { api } from '../lib/api';
import { orderCode, statusMsg } from '../lib/whatsapp';
import { phoneDigits, countryName } from '../lib/countries';
import { paymentLine, RETURN_REASON_LABELS, RETURN_STATUS_LABELS } from '../lib/orderInfo';

const inr = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;

const STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: 'Unpaid checkout',
  pending: 'New',
  confirmed: 'Confirmed',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const NEXT_ACTIONS: Record<OrderStatus, { to: OrderStatus; label: string }[]> = {
  awaiting_payment: [{ to: 'cancelled', label: 'Cancel' }],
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
    paymentLine(o),
    o.customer_name,
    o.phone,
    o.address,
    o.items.map((i) => `${i.name}${i.size ? ` (${i.size})` : ''} x ${i.qty}`).join(' | '),
    String(o.total),
  ]);
  // BOM so Excel detects UTF-8 (names and items can be non-ASCII).
  return (
    '\uFEFF' +
    [['Order', 'Date', 'Status', 'Payment', 'Name', 'Phone', 'Address', 'Items', 'Total'], ...rows]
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
        const waUrl = `https://wa.me/${phoneDigits(order.phone)}?text=${encodeURIComponent(statusMsg(order, status))}`;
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

  async function decide(order: Order, decision: 'approve' | 'reject') {
    if (decision === 'reject' && !confirm(`Decline the return for #${orderCode(order)}?`)) return;
    setBusy(order.id);
    setError('');
    try {
      await api.decideReturn(order.id, decision);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the return');
    } finally {
      setBusy(null);
    }
  }

  async function refund(order: Order) {
    const online = order.payment_method === 'online';
    const answer = prompt(
      online
        ? `Refund how much for #${orderCode(order)}? It goes back to the customer's card/UPI through Razorpay. This cannot be undone.`
        : `Record a refund for #${orderCode(order)} (cash on delivery: pay the customer by UPI/bank yourself first). Amount:`,
      String(order.total),
    );
    if (answer === null) return;
    const amount = Number(answer.replace(/[^\d.]/g, ''));
    if (!amount || amount <= 0) return setError('Enter a refund amount in rupees.');
    setBusy(order.id);
    setError('');
    try {
      await api.refundOrder(order.id, amount);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refund');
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

  const returns = orders.filter((o) => o.return_status === 'requested' || o.return_status === 'approved');
  const open = orders.filter(
    (o) => (o.status === 'pending' || o.status === 'confirmed') && !returns.includes(o),
  );
  const closed = orders.filter(
    (o) => (o.status === 'delivered' || o.status === 'cancelled') && !returns.includes(o),
  );
  // Abandoned online checkouts: only worth a glance, so they go last.
  const unpaid = orders.filter((o) => o.status === 'awaiting_payment');

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>
          Orders{' '}
          <span className="count">
            ({open.length} open{returns.length ? ` · ${returns.length} return${returns.length > 1 ? 's' : ''}` : ''})
          </span>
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
        {[...returns, ...open, ...closed, ...unpaid].map((o) => (
          <div key={o.id} className={`order-card status-${o.status}`}>
            <div className="order-top">
              <b>#{orderCode(o)}</b>
              <span className={`status-badge status-${o.status}`}>{STATUS_LABELS[o.status]}</span>
              <span className={`pay-badge pay-${o.payment_status}`}>{paymentLine(o)}</span>
              {o.country && o.country !== 'IN' && (
                <span className="pay-badge pay-abroad">{countryName(o.country)}</span>
              )}
              <span className="order-when">{when(o.created_at)}</span>
            </div>
            <div className="order-customer">
              <b>{o.customer_name}</b> ·{' '}
              <a href={`tel:+${phoneDigits(o.phone)}`}>{o.phone}</a> ·{' '}
              <a
                href={`https://wa.me/${phoneDigits(o.phone)}`}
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
              {Number(o.shipping) > 0 && (
                <div className="order-item-row">
                  <span>Shipping abroad</span>
                  <span>{inr(o.shipping)}</span>
                </div>
              )}
              <div className="order-item-row order-total">
                <span>Total ({paymentLine(o).toLowerCase()})</span>
                <span>{inr(o.total)}</span>
              </div>
            </div>
            {o.return_status && (
              <div className={`return-box return-${o.return_status}`}>
                <b>{RETURN_STATUS_LABELS[o.return_status]}</b>
                {o.return_reason && <span> · {RETURN_REASON_LABELS[o.return_reason]}</span>}
                {o.return_note && <div className="order-note">“{o.return_note}”</div>}
                {o.return_status === 'requested' && (
                  <div className="item-actions">
                    <button className="chip-btn" disabled={busy === o.id} onClick={() => decide(o, 'approve')}>
                      Approve return
                    </button>
                    <button className="chip-btn danger" disabled={busy === o.id} onClick={() => decide(o, 'reject')}>
                      Decline
                    </button>
                  </div>
                )}
                {o.return_status === 'approved' && (
                  <p className="hint">
                    Arrange the pickup on WhatsApp. Once the piece is back and checked, refund it below.
                  </p>
                )}
              </div>
            )}
            {o.payment_status !== 'refunded' &&
              (o.return_status === 'approved' || (o.status === 'cancelled' && o.payment_status === 'paid')) && (
                <div className="item-actions">
                  <button className="chip-btn danger" disabled={busy === o.id} onClick={() => refund(o)}>
                    {o.payment_method === 'online' ? 'Refund via Razorpay' : 'Mark refunded'}
                  </button>
                </div>
              )}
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
