import { config } from '../config';
import { supabase } from './supabase';
import {
  CheckoutPayload,
  Order,
  OrderInput,
  OrderStatus,
  PaymentConfig,
  Product,
  ProductInput,
  Profile,
  OwnerReview,
  PublicOrder,
  ReturnReason,
} from '../types';

/** Attach the owner's Supabase access token so the API can authorize writes. */
async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handle(res: Response): Promise<unknown> {
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  async listProducts(): Promise<Product[]> {
    return handle(await fetch(`${config.apiUrl}/products`)) as Promise<Product[]>;
  },

  async getProduct(id: string): Promise<Product> {
    return handle(await fetch(`${config.apiUrl}/products/${id}`)) as Promise<Product>;
  },

  async createProduct(input: ProductInput): Promise<Product> {
    return handle(
      await fetch(`${config.apiUrl}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify(input),
      }),
    ) as Promise<Product>;
  },

  async updateProduct(id: string, input: Partial<ProductInput>): Promise<Product> {
    return handle(
      await fetch(`${config.apiUrl}/products/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify(input),
      }),
    ) as Promise<Product>;
  },

  async deleteProduct(id: string): Promise<void> {
    await handle(
      await fetch(`${config.apiUrl}/products/${id}`, {
        method: 'DELETE',
        headers: { ...(await authHeader()) },
      }),
    );
  },

  async reorderProducts(ids: string[]): Promise<void> {
    await handle(
      await fetch(`${config.apiUrl}/products/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ ids }),
      }),
    );
  },

  async placeOrder(
    input: OrderInput,
  ): Promise<{ order: Order; checkout?: CheckoutPayload | null; payment_error?: string }> {
    return handle(
      // The auth header is optional — guests order too; logged-in customers
      // get the order linked to their account.
      await fetch(`${config.apiUrl}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify(input),
      }),
    ) as Promise<{ order: Order; checkout?: CheckoutPayload | null; payment_error?: string }>;
  },

  async paymentConfig(): Promise<PaymentConfig> {
    return handle(await fetch(`${config.apiUrl}/orders/payment-config`)) as Promise<PaymentConfig>;
  },

  async orderStatus(id: string): Promise<PublicOrder> {
    return handle(await fetch(`${config.apiUrl}/orders/${id}/status`)) as Promise<PublicOrder>;
  },

  async trackOrder(code: string, phone: string): Promise<{ id: string }> {
    return handle(
      await fetch(`${config.apiUrl}/orders/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, phone }),
      }),
    ) as Promise<{ id: string }>;
  },

  async addReview(orderId: string, review: { product_id: string; rating: number; body: string }): Promise<void> {
    await handle(
      await fetch(`${config.apiUrl}/orders/${orderId}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(review),
      }),
    );
  },

  async listReviews(): Promise<OwnerReview[]> {
    return handle(
      await fetch(`${config.apiUrl}/reviews`, { headers: { ...(await authHeader()) } }),
    ) as Promise<OwnerReview[]>;
  },

  async setReviewStatus(id: string, status: OwnerReview['status']): Promise<OwnerReview> {
    return handle(
      await fetch(`${config.apiUrl}/reviews/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ status }),
      }),
    ) as Promise<OwnerReview>;
  },

  /** Start or retry the online payment; checkout is null when it is already paid. */
  async payOrder(id: string): Promise<{ order: PublicOrder; checkout: CheckoutPayload | null }> {
    return handle(
      await fetch(`${config.apiUrl}/orders/${id}/pay`, { method: 'POST' }),
    ) as Promise<{ order: PublicOrder; checkout: CheckoutPayload | null }>;
  },

  async verifyPayment(id: string, result: Record<string, string>): Promise<PublicOrder> {
    return handle(
      await fetch(`${config.apiUrl}/orders/${id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(result),
      }),
    ) as Promise<PublicOrder>;
  },

  async switchToCod(id: string): Promise<PublicOrder> {
    return handle(
      await fetch(`${config.apiUrl}/orders/${id}/cod`, { method: 'POST' }),
    ) as Promise<PublicOrder>;
  },

  async requestReturn(
    id: string,
    body: { reason: ReturnReason; note: string; phone?: string },
  ): Promise<PublicOrder> {
    return handle(
      await fetch(`${config.apiUrl}/orders/${id}/return`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify(body),
      }),
    ) as Promise<PublicOrder>;
  },

  async decideReturn(id: string, decision: 'approve' | 'reject'): Promise<Order> {
    return handle(
      await fetch(`${config.apiUrl}/orders/${id}/return/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ decision }),
      }),
    ) as Promise<Order>;
  },

  async refundOrder(id: string, amount?: number): Promise<Order> {
    return handle(
      await fetch(`${config.apiUrl}/orders/${id}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify(amount ? { amount } : {}),
      }),
    ) as Promise<Order>;
  },

  /** Owner records an order taken over the phone or in the shop. */
  async placeManualOrder(input: OrderInput): Promise<Order> {
    return handle(
      await fetch(`${config.apiUrl}/orders/manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify(input),
      }),
    ) as Promise<Order>;
  },

  /** VAPID public key for owner push alerts (null = push not configured). */
  async getPushKey(): Promise<string | null> {
    const body = (await handle(await fetch(`${config.apiUrl}/push/key`))) as { key: string | null };
    return body.key;
  },

  async subscribePush(subscription: PushSubscription): Promise<void> {
    await handle(
      await fetch(`${config.apiUrl}/push/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify(subscription.toJSON()),
      }),
    );
  },

  async unsubscribePush(endpoint: string): Promise<void> {
    await handle(
      await fetch(`${config.apiUrl}/push/subscribe`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ endpoint }),
      }),
    );
  },

  async listMyOrders(): Promise<Order[]> {
    return handle(
      await fetch(`${config.apiUrl}/orders/mine`, { headers: { ...(await authHeader()) } }),
    ) as Promise<Order[]>;
  },

  async getProfile(): Promise<Profile | null> {
    return handle(
      await fetch(`${config.apiUrl}/profile`, { headers: { ...(await authHeader()) } }),
    ) as Promise<Profile | null>;
  },

  async listOrders(): Promise<Order[]> {
    return handle(
      await fetch(`${config.apiUrl}/orders`, { headers: { ...(await authHeader()) } }),
    ) as Promise<Order[]>;
  },

  async updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
    return handle(
      await fetch(`${config.apiUrl}/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ status }),
      }),
    ) as Promise<Order>;
  },

  async uploadImage(file: Blob): Promise<string> {
    const form = new FormData();
    form.append('file', file, 'photo.jpg');
    const res = await fetch(`${config.apiUrl}/upload`, {
      method: 'POST',
      headers: { ...(await authHeader()) },
      body: form,
    });
    const body = (await handle(res)) as { image_url: string };
    return body.image_url;
  },
};
