export type Category =
  | 'lehenga' | 'suit' | 'abaya'
  | 'gharara' | 'sharara' | 'patiala' | 'palazzo' | 'churidar' | 'kameez' | 'frock' | 'top';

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
  /** False when the owner hid the piece from the shop (set in the app). Missing = shown. */
  listed?: boolean;
  /** Stock counts per size ({"M": 3}), or {"_": n} without sizes. Missing key = not counted. */
  stock?: Record<string, number>;
}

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
}

export interface CartItem {
  product: Product;
  qty: number;
  /** Size the customer picked, if the product has sizes. */
  size?: string;
}

export type OrderStatus = 'awaiting_payment' | 'pending' | 'confirmed' | 'delivered' | 'cancelled';
export type PaymentMethod = 'cod' | 'online';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'refunded';
export type ReturnReason = 'damaged' | 'not_as_shown' | 'wrong_item';

/** Snapshot of one ordered product — name/price frozen at order time. */
export interface OrderItem {
  product_id: string;
  name: string;
  price: number;
  qty: number;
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
  total: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  paid_at?: string | null;
  country: string;
  shipping: number;
  delivered_at: string | null;
  return_status: ReturnStatus | null;
  return_reason: ReturnReason | null;
  return_note?: string | null;
  return_requested_at?: string | null;
  refund_id?: string | null;
  refunded_at: string | null;
  /** Set by the API on customer-facing reads. */
  return_eligible?: boolean;
}

/** What anyone with the order link sees (no phone or address). */
export type PublicOrder = Pick<
  Order,
  | 'id' | 'created_at' | 'customer_name' | 'items' | 'total' | 'shipping' | 'country' | 'status'
  | 'payment_method' | 'payment_status' | 'delivered_at' | 'return_status' | 'return_reason'
  | 'refunded_at' | 'return_eligible'
> & {
  /** Pieces of this order already reviewed. */
  reviewed?: string[];
};

/** A published review, as the website reads it. */
export interface Review {
  id: string;
  created_at: string;
  product_id: string;
  name: string;
  rating: number;
  body: string;
}

export interface OwnerReview extends Review {
  order_id: string;
  status: 'pending' | 'published' | 'hidden';
}

/** Razorpay Checkout options from the API. */
export interface CheckoutPayload {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; contact: string };
  notes: Record<string, string>;
}

export interface PaymentConfig {
  online: boolean;
  key_id: string | null;
  intl_shipping: number;
}

/** Saved delivery details — refreshed from each order the customer places. */
export interface Profile {
  user_id: string;
  updated_at: string;
  full_name: string;
  phone: string;
  address: string;
}

export interface OrderInput {
  customer_name: string;
  phone: string;
  address: string;
  note?: string;
  country?: string;
  payment_method?: PaymentMethod;
  items: { product_id: string; qty: number; size?: string }[];
}
