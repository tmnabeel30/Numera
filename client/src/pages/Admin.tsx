import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';
import { Order, Product } from '../types';
import AdminLogin from '../components/AdminLogin';
import ProductForm from '../components/ProductForm';
import ItemList from '../components/ItemList';
import OrderList from '../components/OrderList';
import ManualOrderForm from '../components/ManualOrderForm';
import ReviewList from '../components/ReviewList';
import PushToggle from '../components/PushToggle';

type Tab = 'orders' | 'products' | 'reviews';

const BASE_TITLE = 'Numera Shop Portal';

/** Short attention beep for a new order — best-effort, never throws. */
function beep() {
  try {
    const Ctx =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    osc.onended = () => void ctx.close();
  } catch {
    /* sound is a nicety — the order still shows in the list */
  }
}

export default function Admin() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('orders');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [editing, setEditing] = useState<Product | null>(null);
  const [duplicating, setDuplicating] = useState<Product | null>(null);
  const [adding, setAdding] = useState(false);
  const [recording, setRecording] = useState(false);
  const [isOwner, setIsOwner] = useState(true);
  // null until the first orders load — old pending orders must not beep on login.
  const prevPending = useRef<number | null>(null);

  const formOpen = adding || editing !== null || duplicating !== null;

  function closeForm() {
    setAdding(false);
    setEditing(null);
    setDuplicating(null);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function refresh() {
    try {
      const [p, o] = await Promise.all([api.listProducts(), api.listOrders()]);
      setProducts(p);
      setOrders(o);
      setIsOwner(true);
    } catch (err) {
      // Customers share the same login system — a 403 here means this
      // account is not the shop owner, not a network problem.
      if (err instanceof Error && /not authorized/i.test(err.message)) setIsOwner(false);
    }
  }

  useEffect(() => {
    if (session) refresh();
  }, [session]);

  useEffect(() => {
    const prev = document.title;
    document.title = BASE_TITLE;
    return () => {
      document.title = prev;
    };
  }, []);

  // Keep the Orders tab fresh — the cleanup also covers StrictMode's
  // double-invoke, so only one interval ever runs.
  useEffect(() => {
    if (!session || tab !== 'orders') return;
    const id = setInterval(refresh, 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, tab]);

  const newCount = orders.filter((o) => o.status === 'pending').length;

  // Beep + tab-title alert when pending orders increase; clear it once the
  // owner is looking at the Orders tab again (or nothing is pending).
  useEffect(() => {
    if (prevPending.current !== null && newCount > prevPending.current) {
      beep();
      document.title = `(${newCount} new) ${BASE_TITLE}`;
    } else if (tab === 'orders' || newCount === 0) {
      document.title = BASE_TITLE;
    }
    prevPending.current = newCount;
  }, [orders, newCount, tab]);

  return (
    <div className="portal-shell">
      <header className="portal-header">
        <div>
          <h1>Numera</h1>
          <p>Shop Portal</p>
        </div>
        {session && (
          <button className="btn-quiet" onClick={() => supabase.auth.signOut()}>
            Log out
          </button>
        )}
      </header>

      {!session ? (
        <AdminLogin />
      ) : !isOwner ? (
        <section className="panel">
          <h2>This area is for the shop owner</h2>
          <p className="hint">
            You are logged in as a customer account. Your orders live under{' '}
            <Link to="/account">My account</Link> on the website.
          </p>
          <button className="btn-quiet" onClick={() => supabase.auth.signOut()}>
            Log out
          </button>
        </section>
      ) : (
        <main>
          <div className="portal-tabs" role="tablist">
            <button
              role="tab"
              aria-selected={tab === 'orders'}
              className={`chip${tab === 'orders' ? ' is-active' : ''}`}
              onClick={() => {
                setTab('orders');
                refresh();
              }}
            >
              Orders{newCount > 0 ? ` · ${newCount} new` : ''}
            </button>
            <button
              role="tab"
              aria-selected={tab === 'products'}
              className={`chip${tab === 'products' ? ' is-active' : ''}`}
              onClick={() => setTab('products')}
            >
              Items
            </button>
            <button
              role="tab"
              aria-selected={tab === 'reviews'}
              className={`chip${tab === 'reviews' ? ' is-active' : ''}`}
              onClick={() => setTab('reviews')}
            >
              Reviews
            </button>
          </div>

          {tab === 'reviews' ? (
            <ReviewList products={products} />
          ) : tab === 'orders' ? (
            <>
              <PushToggle />
              <div className="add-item-bar">
                <button className="btn-main" onClick={() => setRecording((v) => !v)}>
                  {recording ? 'Close' : '＋ Record an order'}
                </button>
              </div>
              {recording && (
                <ManualOrderForm
                  products={products}
                  onSaved={() => {
                    setRecording(false);
                    refresh();
                  }}
                />
              )}
              <OrderList orders={orders} onChanged={refresh} />
            </>
          ) : (
            <>
              {formOpen ? (
                <ProductForm
                  editing={editing}
                  duplicating={duplicating}
                  onCancelEdit={closeForm}
                  onSaved={() => {
                    closeForm();
                    refresh();
                  }}
                />
              ) : (
                <div className="add-item-bar">
                  <button className="btn-main" onClick={() => setAdding(true)}>
                    ＋ Add a new item
                  </button>
                </div>
              )}
              <ItemList
                products={products}
                onEdit={(p) => {
                  setDuplicating(null);
                  setAdding(false);
                  setEditing(p);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onDuplicate={(p) => {
                  setEditing(null);
                  setAdding(false);
                  setDuplicating(p);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onChanged={refresh}
              />
            </>
          )}
        </main>
      )}

      <p className="portal-back">
        <Link to="/">← Back to the website</Link>
      </p>
    </div>
  );
}
