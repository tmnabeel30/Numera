-- Adds the "lehenga" category. Run once in the Supabase SQL Editor.
-- Safe to run even if products.category has no CHECK constraint.
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;
ALTER TABLE products
  ADD CONSTRAINT products_category_check
  CHECK (category IN ('suit', 'abaya', 'lehenga'));
