-- 010: Open Food Facts bulk UK import.
-- New columns so imported rows can be told apart, refreshed later, and found by any of
-- their barcodes (one Tasted product per name+brand; other pack sizes ride along).
ALTER TABLE products ADD COLUMN IF NOT EXISTS source        text NOT NULL DEFAULT 'user';
ALTER TABLE products ADD COLUMN IF NOT EXISTS alt_barcodes  text[] NOT NULL DEFAULT '{}';
ALTER TABLE products ADD COLUMN IF NOT EXISTS off_scans     integer NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS off_synced_at timestamptz;
CREATE INDEX IF NOT EXISTS products_alt_barcodes_idx ON products USING gin (alt_barcodes);

-- Rows already seeded from OFF (they all have barcodes) count as OFF data too.
UPDATE products SET source = 'off' WHERE barcode IS NOT NULL AND source = 'user' AND NOT is_fresh;

-- Private staging area, not exposed through the API.
CREATE SCHEMA IF NOT EXISTS staging;
REVOKE ALL ON SCHEMA staging FROM anon, authenticated;
CREATE UNLOGGED TABLE IF NOT EXISTS staging.off_products (
  code text PRIMARY KEY, name text NOT NULL, brand text, cat text, img text,
  stores text[] NOT NULL DEFAULT '{}', scans integer NOT NULL DEFAULT 0,
  qty text, alt text[] NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS staging.import_tokens (token_sha256 text PRIMARY KEY, expires_at timestamptz NOT NULL);

-- Scan lookup: match the main barcode or any alternate pack-size barcode.
CREATE OR REPLACE FUNCTION product_by_barcode(p_code text)
RETURNS SETOF products LANGUAGE sql STABLE SET search_path = public AS $fn$
  SELECT * FROM products WHERE barcode = p_code
  UNION ALL
  SELECT * FROM products WHERE alt_barcodes @> ARRAY[p_code] AND barcode IS DISTINCT FROM p_code
  LIMIT 1;
$fn$;
GRANT EXECUTE ON FUNCTION product_by_barcode(text) TO anon, authenticated;
