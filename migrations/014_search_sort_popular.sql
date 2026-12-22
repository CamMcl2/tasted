-- 014: sorting in search, popular and trending lists from real activity, tolerant barcode lookup.

CREATE INDEX IF NOT EXISTS idx_products_rated ON products (review_count DESC) WHERE review_count > 0;

-- Same search as 011 plus p_sort: '' (best match), 'rating' or 'reviews'. The two sorts only list
-- products that have reviews. 'rating' pulls small samples towards 3.5, so one 5-star review
-- doesn't beat thirty at 4.7.
DROP FUNCTION IF EXISTS search_products(text, text, text, integer, integer);
CREATE OR REPLACE FUNCTION search_products(q text DEFAULT '', p_store text DEFAULT '', p_category text DEFAULT '',
                                           p_limit integer DEFAULT 30, p_offset integer DEFAULT 0,
                                           p_sort text DEFAULT '')
RETURNS SETOF products LANGUAGE plpgsql STABLE SET search_path = public AS $fn$
DECLARE
  lq    text   := btrim(regexp_replace(lower(COALESCE(q, '')), '[%_\\]+', ' ', 'g'));
  lim   int    := LEAST(GREATEST(p_limit, 1), 100);
  off   int    := GREATEST(p_offset, 0);
  words text[];
  pats  text[];
  lkey  text;
BEGIN
  words := regexp_split_to_array(regexp_replace(lq, '\s+', ' ', 'g'), ' ');
  SELECT array_agg('%' || w || '%') INTO pats FROM unnest(words) w;

  IF COALESCE(p_sort, '') IN ('rating', 'reviews') THEN
    RETURN QUERY
    SELECT p.* FROM products p
    WHERE p.is_uk AND p.review_count > 0
      AND (lq = '' OR p.search_text LIKE ALL (pats))
      AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
      AND (COALESCE(p_category, '') = '' OR p.category = p_category)
    ORDER BY CASE WHEN p_sort = 'rating' THEN (p.score * p.review_count + 3.5 * 3) / (p.review_count + 3)
                  ELSE p.review_count END DESC, p.pop DESC, p.id
    LIMIT lim OFFSET off;
    RETURN;
  END IF;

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
    p.is_fresh DESC, p.pop DESC, length(p.search_text), p.id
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
GRANT EXECUTE ON FUNCTION search_products(text, text, text, integer, integer, text) TO anon, authenticated;

-- Popular: what Tasted users scanned and reviewed in the last 30 days, topped up with the
-- hand-picked list and then Open Food Facts scan counts. Two different people are needed before
-- a product counts as popular here, so the placeholder list fades out by itself as people join.
CREATE OR REPLACE FUNCTION popular_products(p_limit integer DEFAULT 24)
RETURNS SETOF products LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
  WITH acts AS (
    SELECT product_id, user_id, 3 AS pts FROM review_authors WHERE created_at > now() - interval '30 days'
    UNION ALL
    SELECT DISTINCT product_id, user_id, 1 FROM scan_logs
    WHERE scanned_at > now() - interval '30 days' AND product_id IS NOT NULL
  ), hot AS (
    SELECT product_id, sum(pts) AS pts FROM acts GROUP BY product_id HAVING count(DISTINCT user_id) >= 2
  ), cand AS (
    SELECT product_id AS id FROM hot
    UNION SELECT id FROM products WHERE featured_rank IS NOT NULL
    UNION (SELECT id FROM products WHERE is_uk ORDER BY pop DESC, id LIMIT 60)
  )
  SELECT p.* FROM cand JOIN products p USING (id) LEFT JOIN hot h ON h.product_id = p.id
  WHERE p.is_uk
  ORDER BY h.pts DESC NULLS LAST, p.featured_rank NULLS LAST, p.pop DESC, p.id
  LIMIT LEAST(GREATEST(p_limit, 1), 60);
$fn$;
GRANT EXECUTE ON FUNCTION popular_products(integer) TO anon, authenticated;

-- Trending: most reviewed in the last 14 days, worked out live (products.weekly_review_count is
-- only refreshed when a review lands, so it never went back down).
CREATE OR REPLACE FUNCTION trending_products(p_limit integer DEFAULT 10)
RETURNS SETOF products LANGUAGE sql STABLE SET search_path = public AS $fn$
  SELECT p.* FROM (
    SELECT product_id, count(*) n, max(created_at) latest FROM reviews
    WHERE created_at > now() - interval '14 days' GROUP BY product_id) r
  JOIN products p ON p.id = r.product_id
  WHERE p.is_uk
  ORDER BY r.n DESC, r.latest DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 30);
$fn$;
GRANT EXECUTE ON FUNCTION trending_products(integer) TO anon, authenticated;
CREATE INDEX IF NOT EXISTS idx_reviews_created ON reviews (created_at DESC);

-- Scanners report the same code as 12 digits (UPC-A) or 13 with a leading zero.
CREATE OR REPLACE FUNCTION product_by_barcode(p_code text)
RETURNS SETOF products LANGUAGE sql STABLE SET search_path = public AS $fn$
  WITH v AS (SELECT ARRAY(SELECT DISTINCT x FROM unnest(ARRAY[
      p_code,
      CASE WHEN length(p_code) = 12 THEN '0' || p_code END,
      CASE WHEN length(p_code) = 13 AND left(p_code, 1) = '0' THEN substr(p_code, 2) END]) x
      WHERE x IS NOT NULL) AS codes)
  SELECT * FROM (
    SELECT p.* FROM products p, v WHERE p.barcode = ANY (v.codes)
    UNION ALL
    SELECT p.* FROM products p, v WHERE p.alt_barcodes && v.codes AND NOT COALESCE(p.barcode = ANY (v.codes), false)
  ) x LIMIT 1;
$fn$;
GRANT EXECUTE ON FUNCTION product_by_barcode(text) TO anon, authenticated;
