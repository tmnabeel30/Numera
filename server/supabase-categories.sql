-- Adds gharara, patiala, palazzo, churidar, kameez, frock and top. Run once in the Supabase SQL Editor.
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;
ALTER TABLE products
  ADD CONSTRAINT products_category_check
  CHECK (category IN ('lehenga', 'suit', 'abaya', 'gharara', 'patiala', 'palazzo', 'churidar', 'kameez', 'frock', 'top'));
