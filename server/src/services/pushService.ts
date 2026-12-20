import webpush from 'web-push';
import { supabase } from '../supabase';
import { env } from '../env';
import { Order } from '../types';

/** Push is optional — without VAPID keys everything here becomes a no-op. */
export const isPushEnabled = Boolean(env.vapidPublicKey && env.vapidPrivateKey);

if (isPushEnabled) {
  webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
}

export async function saveSubscription(subJson: Record<string, unknown>): Promise<void> {
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ endpoint: subJson.endpoint, subscription: subJson }, { onConflict: 'endpoint' });
  if (error) throw error;
}

export async function removeSubscription(endpoint: string): Promise<void> {
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  if (error) throw error;
}

function itemSummary(order: Order): string {
  return (order.items ?? [])
    .map((i) => `${i.qty}x ${i.name}${i.size ? ` (${i.size})` : ''}`)
    .join(', ');
}

/** Alerts every subscribed owner device about a fresh storefront order. */
export async function notifyNewOrder(order: Order): Promise<void> {
  const code = order.id.slice(0, 8).toUpperCase();
  const paid = order.payment_status === 'paid' ? ' (paid online)' : '';
  await notifyOwner({
    title: `New order #${code} - ₹${Number(order.total).toLocaleString('en-IN')}${paid}`,
    body: `${order.customer_name}: ${itemSummary(order)}`,
    url: '/admin',
  });
}

/** Any owner alert (new orders, return requests). */
export async function notifyOwner(message: { title: string; body: string; url: string }): Promise<void> {
  if (!isPushEnabled) return;

  const { data, error } = await supabase.from('push_subscriptions').select('*');
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length === 0) return;

  const payload = JSON.stringify(message);

  await Promise.all(
    rows.map(async (row) => {
      try {
        await webpush.sendNotification(row.subscription as webpush.PushSubscription, payload);
      } catch (err) {
        // Gone/Not Found — the browser dropped this subscription; clean it up.
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await removeSubscription(row.endpoint as string);
      }
    }),
  );
}
