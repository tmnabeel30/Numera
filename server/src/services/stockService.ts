import { supabase } from '../supabase';
import { Order, Product } from '../types';
import { cleanStock, stockKey, withStockFlags } from './inventory';

/**
 * Take an order's pieces off the stock counts ('take'), or put them back ('return').
 * Each order does this at most once each way (orders.stock_deducted), so the
 * checkout callback, the webhook and a cancel can all race safely. Best effort:
 * a stock problem is logged and never fails the order itself.
 */
export async function moveStockForOrder(order: Order, direction: 'take' | 'return'): Promise<void> {
  try {
    const wasDeducted = direction === 'return';
    const { data: flipped, error } = await supabase
      .from('orders')
      .update({ stock_deducted: !wasDeducted })
      .eq('id', order.id)
      .eq('stock_deducted', wasDeducted)
      .select('id')
      .maybeSingle();
    if (error) {
      console.warn('Stock not updated for order', order.id, error.message);
      return;
    }
    if (!flipped) return; // already done

    const ids = [...new Set(order.items.map((i) => i.product_id))];
    const { data: rows, error: readError } = await supabase
      .from('products')
      .select('id, name, sizes, sold_out_sizes, sold_out, stock')
      .in('id', ids);
    if (readError) throw readError;

    for (const p of (rows ?? []) as Product[]) {
      const stock = cleanStock(p.stock);
      let changed = false;
      for (const item of order.items.filter((i) => i.product_id === p.id)) {
        const key = stockKey(p, item.size);
        if (!key) continue;
        const delta = direction === 'take' ? -item.qty : item.qty;
        stock[key] = Math.max(0, (stock[key] ?? 0) + delta);
        changed = true;
      }
      if (!changed) continue;
      const { error: saveError } = await supabase
        .from('products')
        .update(withStockFlags({ ...p, stock }))
        .eq('id', p.id);
      if (saveError) console.warn(`Stock not saved for "${p.name}":`, saveError.message);
    }
  } catch (e) {
    console.warn('Stock not updated for order', order.id, (e as Error).message);
  }
}
