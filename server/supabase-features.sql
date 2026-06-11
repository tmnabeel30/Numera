-- Numera — feature pack: per-size stock, featured items, owner push alerts
-- Applied automatically via psql on 2026-06-11 (kept here as the migration record).

alter table public.products
  add column if not exists sold_out_sizes jsonb not null default '[]'::jsonb,
  add column if not exists featured boolean not null default false;

-- Browser push subscriptions for the owner's new-order alerts.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  created_at timestamptz not null default now(),
  subscription jsonb not null
);
alter table public.push_subscriptions enable row level security;
