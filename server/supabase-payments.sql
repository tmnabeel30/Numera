-- Numera — online payments (Razorpay), orders from abroad, returns and refunds.
-- Run once in the Supabase SQL Editor. Safe to run again.

alter table public.orders
  add column if not exists payment_method text not null default 'cod',
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists razorpay_order_id text,
  add column if not exists razorpay_payment_id text,
  add column if not exists paid_at timestamptz,
  add column if not exists country text not null default 'IN',
  add column if not exists shipping numeric not null default 0,
  add column if not exists delivered_at timestamptz,
  add column if not exists return_status text,
  add column if not exists return_reason text,
  add column if not exists return_note text,
  add column if not exists return_requested_at timestamptz,
  add column if not exists refund_id text,
  add column if not exists refunded_at timestamptz;

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('awaiting_payment', 'pending', 'confirmed', 'delivered', 'cancelled'));

alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('cod', 'online'));

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'pending', 'paid', 'failed', 'refunded'));

alter table public.orders drop constraint if exists orders_return_status_check;
alter table public.orders add constraint orders_return_status_check
  check (return_status is null or return_status in ('requested', 'approved', 'rejected', 'refunded'));

alter table public.orders drop constraint if exists orders_return_reason_check;
alter table public.orders add constraint orders_return_reason_check
  check (return_reason is null or return_reason in ('damaged', 'not_as_shown', 'wrong_item'));

create unique index if not exists orders_razorpay_order_id_idx
  on public.orders (razorpay_order_id) where razorpay_order_id is not null;

-- Orders already delivered before this change: start their return window from the order date.
update public.orders set delivered_at = created_at where status = 'delivered' and delivered_at is null;
