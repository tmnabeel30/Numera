-- Inventory: hide pieces from the website and count stock.
-- Safe to run more than once.

-- Whether the piece shows on the website. Hidden pieces stay in the app and the admin page.
alter table public.products add column if not exists listed boolean not null default true;

-- Stock counts: {"S": 3, "M": 0} per size, or {"_": 4} for a piece without sizes.
-- A size with no entry is not counted (the in-stock / sold-out switch decides).
alter table public.products add column if not exists stock jsonb not null default '{}'::jsonb;

-- Set once an order has taken its pieces off the stock counts, so it never happens twice,
-- and so cancelling the order puts exactly those pieces back.
alter table public.orders add column if not exists stock_deducted boolean not null default false;
