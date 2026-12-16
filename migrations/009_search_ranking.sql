-- Migration 009: search ranking and typo tolerance
-- * Within the same match tier, closer overall matches come first ("apples" ranks
--   "Braeburn Apples" above an apple smoothie).
-- * Drops the SET pg_trgm.word_similarity_threshold clause from 007 (Supabase no longer lets
--   this role set it). The indexed fuzzy match therefore uses the default 0.6 threshold, and
--   when that finds nothing a looser typo pass runs ("digestvies" still finds digestives).
CREATE OR REPLACE FUNCTION search_products(q text DEFAULT '', p_store text DEFAULT '', p_category text DEFAULT '',
                                p_limit int DEFAULT 30, p_offset int DEFAULT 0)
RETURNS SETOF products LANGUAGE plpgsql STABLE
SET search_path = public
AS $fn$
DECLARE
  lq text := lower(btrim(COALESCE(q, '')));
  lim int := LEAST(GREATEST(p_limit, 1), 100);
  off int := GREATEST(p_offset, 0);
BEGIN
  RETURN QUERY
  SELECT p.* FROM products p
  WHERE p.is_uk
    AND (lq = '' OR p.search_text LIKE '%' || lq || '%' OR lq <% p.search_text)
    AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
    AND (COALESCE(p_category, '') = '' OR p.category = p_category)
  ORDER BY
    CASE WHEN lq <> '' AND (p.search_text LIKE lq || '%' OR p.search_text LIKE '% ' || lq || '%') THEN 0
         ELSE 1 END,
    (lq <> '' AND p.is_fresh) DESC,   -- "banana": the actual bananas before banana-flavoured things
    CASE WHEN lq <> '' THEN word_similarity(lq, p.search_text) ELSE 0 END DESC,
    CASE WHEN lq <> '' THEN similarity(lq, p.search_text) ELSE 0 END DESC,
    p.review_count DESC NULLS LAST,
    (p.image_url IS NOT NULL) DESC,
    p.name, p.id
  LIMIT lim OFFSET off;

  IF NOT FOUND AND off = 0 AND length(lq) >= 4 THEN
    RETURN QUERY
    SELECT p.* FROM products p
    WHERE p.is_uk
      AND word_similarity(lq, p.search_text) > 0.4
      AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
      AND (COALESCE(p_category, '') = '' OR p.category = p_category)
    ORDER BY word_similarity(lq, p.search_text) DESC, p.review_count DESC NULLS LAST, p.name, p.id
    LIMIT lim;
  END IF;
END;
$fn$;
