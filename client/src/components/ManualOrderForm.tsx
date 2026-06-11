import { useState, FormEvent } from 'react';
import { Product } from '../types';
import { api } from '../lib/api';
import { sizesOf } from '../lib/product';
import { useToast } from './Toast';

const PICKUP_ADDRESS = 'Recorded at shop (phone / walk-in order)';

interface Row {
  product_id: string;
  size: string;
  qty: number;
}

const emptyRow = (): Row => ({ product_id: '', size: '', qty: 1 });

export default function ManualOrderForm({
  products,
  onSaved,
}: {
  products: Product[];
  onSaved: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const byId = (id: string) => products.find((p) => p.id === id);

  const total = rows.reduce((sum, r) => {
    const p = byId(r.product_id);
    return p ? sum + Number(p.price) * r.qty : sum;
  }, 0);

  function setRow(index: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!name.trim()) return setError("Please enter the customer's name.");
    if (!/^(\+?91|0)?[6-9]\d{9}$/.test(phone.replace(/[\s-]/g, '')))
      return setError('Please enter a valid 10-digit mobile number.');
    if (rows.length === 0 || rows.some((r) => !r.product_id))
      return setError('Pick an item for every row (or remove empty rows).');
    for (const r of rows) {
      const p = byId(r.product_id)!;
      if (sizesOf(p).length > 0 && !r.size) return setError(`Pick a size for “${p.name}”.`);
    }

    setBusy(true);
    try {
      await api.placeManualOrder({
        customer_name: name.trim(),
        phone: phone.trim(),
        address: address.trim() || PICKUP_ADDRESS,
        note: note.trim(),
        items: rows.map((r) => ({
          product_id: r.product_id,
          qty: r.qty,
          size: r.size || undefined,
        })),
      });
      // The parent unmounts this form on save — a toast survives that.
      toast('Order recorded ✓ It shows in the list as confirmed.');
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the order. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>Record an order</h2>
      <p className="hint">
        For phone or walk-in sales — it goes straight in as <b>confirmed</b>, skipping stock
        checks, and counts in your order history.
      </p>
      <form onSubmit={onSubmit} noValidate>
        <label>
          Customer name
          <input
            type="text"
            maxLength={80}
            required
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label>
          Mobile number
          <input
            type="text"
            inputMode="tel"
            required
            placeholder="10-digit mobile number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>

        <label>
          Delivery address <small>optional — leave empty for shop pickup</small>
          <textarea
            rows={2}
            placeholder="Leave empty if the customer takes it from the shop"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>

        <div className="manual-items">
          <span className="sizes-label">Items</span>
          {rows.map((row, i) => {
            const p = byId(row.product_id);
            const sizes = p ? sizesOf(p) : [];
            return (
              <div key={i} className="manual-item-row">
                <select
                  className="manual-product"
                  aria-label="Item"
                  value={row.product_id}
                  onChange={(e) => setRow(i, { product_id: e.target.value, size: '' })}
                >
                  <option value="">Choose an item…</option>
                  {products.map((prod) => (
                    <option key={prod.id} value={prod.id}>
                      {prod.name} — ₹{Number(prod.price).toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
                {sizes.length > 0 && (
                  <select
                    className="manual-size"
                    aria-label="Size"
                    value={row.size}
                    onChange={(e) => setRow(i, { size: e.target.value })}
                  >
                    <option value="">Size…</option>
                    {sizes.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  className="manual-qty"
                  type="number"
                  min={1}
                  max={20}
                  inputMode="numeric"
                  aria-label="Quantity"
                  value={row.qty}
                  onChange={(e) =>
                    setRow(i, { qty: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })
                  }
                />
                <button
                  type="button"
                  className="chip-btn danger"
                  aria-label="Remove this item"
                  disabled={rows.length === 1}
                  onClick={() => removeRow(i)}
                >
                  ✕
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="chip-btn"
            onClick={() => setRows((prev) => [...prev, emptyRow()])}
          >
            ＋ Add another item
          </button>
          <div className="manual-total">
            <span>Total</span>
            <b>₹{total.toLocaleString('en-IN')}</b>
          </div>
        </div>

        <label>
          Note <small>optional — colour preference, delivery time…</small>
          <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        <button type="submit" className="btn-main" disabled={busy}>
          {busy ? 'Recording…' : `Record order · ₹${total.toLocaleString('en-IN')}`}
        </button>
        {error && <p className="form-error">{error}</p>}
      </form>
    </section>
  );
}
