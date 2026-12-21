export const CATEGORY_KEYS = ['lehenga', 'suit', 'abaya', 'gharara', 'sharara', 'patiala', 'palazzo', 'churidar', 'kameez', 'frock', 'top'] as const;
export type Category = (typeof CATEGORY_KEYS)[number];

export interface Product {
  id: string;
  created_at: string;
  name: string;
  price: number;
  /** Optional pre-sale price — storefront shows a SALE badge when > price. */
  original_price: number | null;
  category: Category;
  description: string;
  /** Cover photo — kept in sync with image_urls[0] for backwards compatibility. */
  image_url: string;
  /** Full photo gallery, cover first. */
  image_urls: string[];
  /** Available sizes, e.g. ["Unstitched"] or ["52", "54", "56"]. */
  sizes: string[];
  /** Subset of `sizes` currently out of stock (whole-product sold_out still wins). */
  sold_out_sizes: string[];
  /** Featured items appear first in the storefront grid. */
  featured: boolean;
  sold_out: boolean;
  /** Shown on the website. Hidden pieces stay in the app and admin. Missing = listed. */
  listed?: boolean;
  /** Stock counts per size ({"M": 3}), or {"_": n} for a piece without sizes. Missing key = not counted. */
  stock?: StockCounts;
}

/** Key used in `stock` for a piece that has no sizes. */
export const UNSIZED_STOCK_KEY = '_';
export type StockCounts = Record<string, number>;

export interface ProductInput {
  name: string;
  price: number;
  original_price?: number | null;
  category: Category;
  description?: string;
  image_url?: string;
  image_urls?: string[];
  sizes?: string[];
  sold_out_sizes?: string[];
  featured?: boolean;
  sold_out?: boolean;
  listed?: boolean;
  stock?: StockCounts;
}

/**
 * awaiting_payment: an online order whose payment has not gone through yet.
 * It turns into 'pending' (a normal new order) the moment the payment lands.
 */
export type OrderStatus = 'awaiting_payment' | 'pending' | 'confirmed' | 'delivered' | 'cancelled';
export type PaymentMethod = 'cod' | 'online';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'refunded';
export type ReturnReason = 'damaged' | 'not_as_shown' | 'wrong_item';
export const RETURN_REASONS: ReturnReason[] = ['damaged', 'not_as_shown', 'wrong_item'];
/** Returns are accepted for this many days after delivery. */
export const RETURN_WINDOW_DAYS = 7;

/** Snapshot of one ordered product — name/price frozen at order time. */
export interface OrderItem {
  product_id: string;
  name: string;
  price: number;
  qty: number;
  /** Size the customer picked, if the product has sizes. */
  size?: string;
}

export interface Order {
  id: string;
  created_at: string;
  /** Set when the order was placed while logged in; null for guest orders. */
  user_id: string | null;
  customer_name: string;
  phone: string;
  address: string;
  note: string;
  items: OrderItem[];
  /** Grand total = items + shipping, in rupees. */
  total: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  paid_at: string | null;
  /** ISO country code of the delivery address, 'IN' for India. */
  country: string;
  shipping: number;
  delivered_at: string | null;
  return_status: ReturnStatus | null;
  return_reason: ReturnReason | null;
  return_note: string | null;
  return_requested_at: string | null;
  refund_id: string | null;
  refunded_at: string | null;
}

/** Saved delivery details — refreshed from each order the customer places. */
export interface Profile {
  user_id: string;
  updated_at: string;
  full_name: string;
  phone: string;
  address: string;
}

/** What the storefront sends — prices are looked up server-side, never trusted. */
export interface OrderInput {
  customer_name: string;
  phone: string;
  address: string;
  note?: string;
  country: string;
  payment_method: PaymentMethod;
  items: { product_id: string; qty: number; size?: string }[];
}
