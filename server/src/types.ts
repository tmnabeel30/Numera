export const CATEGORY_KEYS = ['lehenga', 'suit', 'abaya', 'gharara', 'patiala', 'palazzo', 'churidar', 'kameez', 'frock', 'top'] as const;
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

export type OrderStatus = 'pending' | 'confirmed' | 'delivered' | 'cancelled';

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
  total: number;
  status: OrderStatus;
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
  items: { product_id: string; qty: number; size?: string }[];
}
