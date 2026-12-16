-- 011: fast search and aisle browsing on the 92k catalogue, ranked by popularity.
-- pop = Tasted reviews (weighted heavily) + Open Food Facts scan count.
ALTER TABLE products ADD COLUMN IF NOT EXISTS pop integer
  GENERATED ALWAYS AS (COALESCE(review_count, 0) * 1000 + COALESCE(off_scans, 0)) STORED;
CREATE INDEX IF NOT EXISTS idx_products_uk_cat_pop ON products (category, pop DESC, id) WHERE is_uk;
CREATE INDEX IF NOT EXISTS idx_products_uk_pop     ON products (pop DESC, id) WHERE is_uk;
DROP INDEX IF EXISTS idx_products_uk_browse;
DROP INDEX IF EXISTS idx_products_barcode;          -- duplicate of products_barcode_key

CREATE OR REPLACE FUNCTION search_products(q text DEFAULT '', p_store text DEFAULT '', p_category text DEFAULT '',
                                           p_limit integer DEFAULT 30, p_offset integer DEFAULT 0)
RETURNS SETOF products LANGUAGE plpgsql STABLE SET search_path = public AS $fn$
DECLARE
  lq    text   := btrim(regexp_replace(lower(COALESCE(q, '')), '[%_\\]+', ' ', 'g'));
  lim   int    := LEAST(GREATEST(p_limit, 1), 100);
  off   int    := GREATEST(p_offset, 0);
  words text[];
  pats  text[];
  lkey  text;
BEGIN
  IF lq = '' THEN
    RETURN QUERY
    SELECT p.* FROM products p
    WHERE p.is_uk
      AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
      AND (COALESCE(p_category, '') = '' OR p.category = p_category)
    ORDER BY p.pop DESC, p.id
    LIMIT lim OFFSET off;
    RETURN;
  END IF;

  words := regexp_split_to_array(regexp_replace(lq, '\s+', ' ', 'g'), ' ');
  SELECT array_agg('%' || w || '%') INTO pats FROM unnest(words) w;
  SELECT w INTO lkey FROM unnest(words) w ORDER BY length(w) DESC LIMIT 1;

  -- Every word must appear (any order). The longest word drives the trigram index.
  RETURN QUERY
  SELECT p.* FROM products p
  WHERE p.is_uk
    AND p.search_text LIKE '%' || lkey || '%'
    AND p.search_text LIKE ALL (pats)
    AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
    AND (COALESCE(p_category, '') = '' OR p.category = p_category)
  ORDER BY
    -- 0: the name is the query or ends with it ("Semi Skimmed Milk" for "milk")
    -- 1: a word starts with the query; 2: anything else
    CASE WHEN lower(p.name) = lq OR lower(p.name) LIKE '% ' || lq THEN 0
         WHEN p.search_text LIKE lq || '%' OR p.search_text LIKE '% ' || lq || '%' THEN 1 ELSE 2 END,
    p.is_fresh DESC,
    p.pop DESC,
    length(p.search_text),
    p.id
  LIMIT lim OFFSET off;

  -- Nothing found: try a typo-tolerant pass (trigram index, default 0.6 threshold).
  IF NOT FOUND AND off = 0 AND length(lq) >= 4 THEN
    RETURN QUERY
    SELECT p.* FROM products p
    WHERE p.is_uk
      AND lq <% p.search_text
      AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
      AND (COALESCE(p_category, '') = '' OR p.category = p_category)
    ORDER BY word_similarity(lq, p.search_text) DESC, p.pop DESC, p.id
    LIMIT lim;
  END IF;
END;
$fn$;
