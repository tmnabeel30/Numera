-- Reviews from real buyers. A review belongs to a delivered order, one per piece.
-- Safe to run more than once.
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  -- First name only, taken from the order.
  name text not null,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '',
  status text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  unique (order_id, product_id)
);

-- Writing goes through the API. The website may only read published reviews, and never which order they came from.
alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select (id, created_at, product_id, name, rating, body, status) on public.reviews to anon, authenticated;
drop policy if exists "Published reviews are public" on public.reviews;
create policy "Published reviews are public" on public.reviews
  for select to anon, authenticated using (status = 'published');
