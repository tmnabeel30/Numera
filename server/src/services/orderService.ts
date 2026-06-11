import { supabase } from '../supabase';
import { httpError } from '../middleware/errorHandler';
import { notifyNewOrder } from './pushService';
import { Order, OrderInput, OrderItem, OrderStatus, Product } from '../types';

/**
 * Create an order from a validated input. Prices come from the database,
 * not the client, and sold-out items are rejected. When the customer is
 * logged in, the order is linked to their account and their saved delivery
 * details are refreshed for next time. Manual orders (owner recording a sale
 * that already happened) skip stock checks and start out confirmed.
 */
export async function createOrder(
  input: OrderInput,
  userId?: string,
  opts?: { manual?: boolean },
): Promise<Order> {
  const manual = opts?.manual ?? false;
  const ids = input.items.map((i) => i.product_id);

  const { data, error } = await supabase.from('products').select('*').in('id', ids);
  if (error) throw error;
  const products = (data ?? []) as Product[];

  const items: OrderItem[] = input.items.map((i) => {
    const product = products.find((p) => p.id === i.product_id);
    if (!product) throw httpError(400, 'One of the items is no longer available');
    if (!manual) {
      const soldOutSizes = product.sold_out_sizes ?? [];
      const sizes = product.sizes ?? [];
      const everySizeOut = sizes.length > 0 && sizes.every((s) => soldOutSizes.includes(s));
      if (product.sold_out || everySizeOut)
        throw httpError(400, `"${product.name}" has just sold out`);
      if (i.size && soldOutSizes.includes(i.size))
        throw httpError(400, `"${product.name}" in size ${i.size} has just sold out`);
    }
    const item: OrderItem = {
      product_id: product.id,
      name: product.name,
      price: Number(product.price),
      qty: i.qty,
    };
    if (i.size) item.size = i.size;
    return item;
  });

  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);

  const row: Record<string, unknown> = {
    customer_name: input.customer_name,
    phone: input.phone,
    address: input.address,
    note: input.note ?? '',
    items,
    total,
  };
  // A manual order has already been agreed with the customer.
  if (manual) row.status = 'confirmed';

  // Only reference user_id when there is one, so guest checkout keeps
  // working even before the accounts migration has been applied.
  let { data: created, error: insertError } = await supabase
    .from('orders')
    .insert(userId ? { ...row, user_id: userId } : row)
    .select()
    .single();

  // Accounts migration not applied yet — never lose the order over it.
  if (insertError && userId && insertError.message.includes('user_id')) {
    console.warn('orders.user_id missing — run supabase-accounts.sql. Saving as guest order.');
    ({ data: created, error: insertError } = await supabase
      .from('orders')
      .insert(row)
      .select()
      .single());
  }
  if (insertError) throw insertError;

  // Owner push alert — fire-and-forget, a push failure must never affect the order.
  if (!manual) {
    try {
      void notifyNewOrder(created as Order).catch((err) => {
        console.warn('Push notification failed:', err?.message ?? err);
      });
    } catch (err) {
      console.warn('Push notification failed:', err);
    }
  }

  if (userId) {
    // Best-effort: a failed profile save must never fail the order itself.
    const { error: profileError } = await supabase.from('profiles').upsert({
      user_id: userId,
      updated_at: new Date().toISOString(),
      full_name: input.customer_name,
      phone: input.phone,
      address: input.address,
    });
    if (profileError) console.warn('Could not save profile:', profileError.message);
  }

  return created as Order;
}

export async function listOrdersForUser(userId: string): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Order[];
}

export async function listOrders(): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Order[];
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  const { data, error } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw httpError(404, 'Order not found');
  return data as Order;
}
