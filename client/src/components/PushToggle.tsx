import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const supported =
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  typeof window !== 'undefined' &&
  'PushManager' in window &&
  'Notification' in window;

/** VAPID key as the BufferSource pushManager.subscribe expects. */
function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

type State = 'loading' | 'off' | 'on' | 'denied' | 'unconfigured';

/** Owner opt-in to a browser notification for every new order. */
export default function PushToggle() {
  const [state, setState] = useState<State>('loading');
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    // Fetch the key up front so enable() can prompt for permission
    // synchronously in the tap — Safari drops the gesture after an await.
    Promise.all([
      navigator.serviceWorker.register('/sw.js').then((reg) => reg.pushManager.getSubscription()),
      api.getPushKey().catch(() => null),
    ])
      .then(([sub, vapidKey]) => {
        if (cancelled) return;
        setKey(vapidKey);
        if (sub) setState('on');
        else if (!vapidKey) setState('unconfigured');
        else if (Notification.permission === 'denied') setState('denied');
        else setState('off');
      })
      .catch(() => {
        if (!cancelled) setState('off');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setError('');
    try {
      if (!key) return setState('unconfigured');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted')
        return setState(permission === 'denied' ? 'denied' : 'off');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      });
      await api.subscribePush(sub);
      setState('on');
    } catch {
      setError("Couldn't turn on alerts — try again in a minute.");
    }
  }

  async function disable() {
    setError('');
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api.unsubscribePush(sub.endpoint).catch(() => {
          /* server row is also cleaned up when a send fails */
        });
        await sub.unsubscribe();
      }
      setState('off');
    } catch {
      setError("Couldn't turn off alerts on this device.");
    }
  }

  if (!supported) return null;

  return (
    <div className="push-toggle">
      {state === 'on' && (
        <>
          <span className="push-on">🔔 Order alerts are on for this device.</span>
          <button className="chip-btn" onClick={disable}>
            Turn off
          </button>
        </>
      )}
      {state === 'off' && (
        <button className="chip-btn" onClick={enable}>
          🔔 Enable order alerts
        </button>
      )}
      {state === 'denied' && (
        <span className="push-hint">Alerts are blocked in your browser settings.</span>
      )}
      {state === 'unconfigured' && (
        <span className="push-hint">Alerts are not configured on the server yet.</span>
      )}
      {error && <span className="push-hint push-error">{error}</span>}
    </div>
  );
}
