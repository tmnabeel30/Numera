-- Numera — customer accounts: orders linked to users + saved delivery details
-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query).

-- Orders placed while logged in are linked to the customer's account.
-- Guest orders keep user_id NULL — guest checkout stays available.
alter table public.orders
  add column if not exists user_id uuid references auth.users (id) on delete set null;

create index if not exists orders_user_id_idx on public.orders (user_id);

-- Saved delivery details, refreshed from each order the customer places.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now(),
  full_name text not null default '',
  phone text not null default '',
  address text not null default ''
);

-- All reads/writes go through the API with the service-role key.
alter table public.profiles enable row level security;

-- Tip: for instant signup without email verification, turn OFF
-- Authentication → Sign In / Up → "Confirm email" in the Supabase Dashboard.
