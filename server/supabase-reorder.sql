-- Add manual sort order to products.
-- Run once in Supabase SQL Editor.

ALTER TABLE products ADD COLUMN IF NOT EXISTS sort_order integer DEFAULT 0;

-- Initialise using newest-first so existing order is preserved.
WITH ranked AS (
  SELECT id, (ROW_NUMBER() OVER (ORDER BY created_at DESC))::integer AS rn
  FROM products
)
UPDATE products SET sort_order = ranked.rn FROM ranked WHERE products.id = ranked.id;
