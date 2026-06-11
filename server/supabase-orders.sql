-- Numera — orders table
-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query).

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  customer_name text not null,
  phone text not null,
  address text not null,
  note text not null default '',
  -- Snapshot of what was ordered (name/price at order time), so later
  -- product edits or deletions never corrupt order history.
  items jsonb not null,
  total numeric not null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'delivered', 'cancelled'))
);

-- All reads/writes go through the API with the service-role key.
-- RLS stays on with no public policies so the anon key can't touch orders.
alter table public.orders enable row level security;
