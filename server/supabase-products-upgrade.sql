-- Numera — product listing upgrade: photo galleries, sizes, sale price
-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query).

alter table public.products
  add column if not exists image_urls jsonb not null default '[]'::jsonb,
  add column if not exists sizes jsonb not null default '[]'::jsonb,
  add column if not exists original_price numeric;

-- Carry existing single photos into the new gallery so nothing disappears.
update public.products
  set image_urls = jsonb_build_array(image_url)
  where image_url <> '' and image_urls = '[]'::jsonb;
