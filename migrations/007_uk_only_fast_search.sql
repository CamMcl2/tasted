-- Migration 007: UK-only catalogue, faster search, featured ("popular") products
--
-- 1. Products whose names are clearly not UK packaging (French, German, Polish… labels)
--    are hidden, not deleted: is_uk = false. To bring one back:
--      UPDATE products SET is_uk = true, non_uk_reason = NULL WHERE id = '…';
--    To undo the whole thing:  UPDATE products SET is_uk = true, non_uk_reason = NULL;
--    Products added later by scanning are always is_uk = true (someone scanned it in a UK shop).
-- 2. search_text column + trigram index so name/brand search uses the index instead of
--    scanning every row.
-- 3. featured_rank: hand-picked placeholder list for the home screen "Popular in the UK" row.
--    It is data, not code: change it with UPDATE products SET featured_rank = … .

ALTER TABLE products ADD COLUMN IF NOT EXISTS is_uk boolean NOT NULL DEFAULT true;
ALTER TABLE products ADD COLUMN IF NOT EXISTS non_uk_reason text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS featured_rank int;

CREATE OR REPLACE FUNCTION tasted_non_uk_reason(p_name text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $fn$
  WITH c AS (
    SELECT regexp_replace(lower(COALESCE(p_name, '')),
      -- phrases and accented words that are normal on UK packs
      '(fromage frais|caf[ée] au lait|pains? au (chocolat|chocolate|lait|raisin)|au gratin|pur[ée]e|jalape[ñn]o|cr[èe]me|fra[îi]che|caf[ée]|ros[ée]|n[āa]kd|fum[ée]|r[öo]sti|nestl[ée]|pi[ñn]a|br[ûu]l[ée]e|frapp[ée]|flamb[ée]|consomm[ée]|p[âa]t[ée]|saut[ée]|souffl[ée]|m[üu]e?sli|[ée]clair|cr[êe]pe|d[ée]cor|na[ïi]ve|entr[ée]e|gruy[èe]re|ma[ñn]ana|h[äa]agen|m[üu]ller|[’‘“”–—£€])',
      ' ', 'g') AS t
  )
  SELECT CASE
    WHEN t ~ '[^\x01-\x7f]' THEN 'foreign characters'
    WHEN t ~ '\m(avec|mit|und|ohne|fur|aux|au|et|des|du|och|med|uit|het|een|sans|pour|para|sabor|gusto|saveur|lait|fromage|sucre|leche|queso|majonez|serek|kase|zucker|biologique|vollmilch|schokolade|pates|naturale|frutta|getranke|keks|kekse|zwieback|vaniglia|vanille|citron|noisettes|amandes|poulet|jambon|boeuf|saumon|thon|haricots|poivre|huile|miel|epices|confiture|sel|gazeuse|eau|boisson|jus|brot|wurst|kartoffel|mleko|ser|sok|woda|z|w|na|sa|kokosnuss|heidelbeere|majoneesi)\M' THEN 'foreign words'
  END
  FROM c;
$fn$;

UPDATE products SET is_uk = false, non_uk_reason = tasted_non_uk_reason(name)
WHERE tasted_non_uk_reason(name) IS NOT NULL AND review_count = 0;

-- Indexed search text
ALTER TABLE products ADD COLUMN IF NOT EXISTS search_text text
  GENERATED ALWAYS AS (lower(name || ' ' || COALESCE(brand, ''))) STORED;
CREATE INDEX IF NOT EXISTS idx_products_search_trgm ON products USING gin (search_text gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_products_uk_browse ON products (category, review_count DESC, name) WHERE is_uk;
CREATE INDEX IF NOT EXISTS idx_products_featured ON products (featured_rank) WHERE featured_rank IS NOT NULL;
-- duplicate trigram indexes from earlier migrations
DROP INDEX IF EXISTS idx_products_name_trgm;
DROP INDEX IF EXISTS idx_products_brand_trgm;

DROP FUNCTION IF EXISTS search_products(text, text, text, int, int);
CREATE FUNCTION search_products(q text DEFAULT '', p_store text DEFAULT '', p_category text DEFAULT '',
                                p_limit int DEFAULT 30, p_offset int DEFAULT 0)
RETURNS SETOF products LANGUAGE sql STABLE
SET search_path = public
SET pg_trgm.word_similarity_threshold = 0.45
AS $fn$
  SELECT p.* FROM products p
  WHERE p.is_uk
    AND (COALESCE(q, '') = ''
         OR p.search_text LIKE '%' || lower(q) || '%'
         OR lower(q) <% p.search_text)
    AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
    AND (COALESCE(p_category, '') = '' OR p.category = p_category)
  ORDER BY
    CASE WHEN COALESCE(q, '') <> '' AND p.search_text LIKE lower(q) || '%' THEN 0
         WHEN COALESCE(q, '') <> '' AND p.search_text LIKE '% ' || lower(q) || '%' THEN 1
         ELSE 2 END,
    CASE WHEN COALESCE(q, '') <> '' THEN word_similarity(lower(q), p.search_text) ELSE 0 END DESC,
    p.review_count DESC NULLS LAST,
    (p.image_url IS NOT NULL) DESC,
    p.name, p.id
  LIMIT LEAST(GREATEST(p_limit, 1), 100) OFFSET GREATEST(p_offset, 0);
$fn$;
GRANT EXECUTE ON FUNCTION search_products(text, text, text, int, int) TO anon, authenticated;

-- Placeholder "Popular in the UK" list: big UK grocery brands (The Grocer / NiQ Britain's
-- Biggest Brands), one well-known product each.
UPDATE products SET featured_rank = NULL WHERE featured_rank IS NOT NULL;
UPDATE products p SET featured_rank = f.rank
FROM (VALUES
  (1,'d11abc3f-d2b5-42b5-a2f9-ab0505d60fac'),  -- Cadbury Dairy Milk
  (2,'84eaceee-1ba3-4f84-b8f4-15e2f320feac'),  -- Walkers Ready Salted
  (3,'d22a3fe5-8606-4af1-aeaa-5e6fbea4f5fb'),  -- Coca-Cola
  (4,'82c9ea34-4c90-4594-9959-97fdab6957a2'),  -- Yorkshire Tea
  (5,'a557a11d-7168-47ca-a27c-537b5548d953'),  -- Heinz Baked Beans
  (6,'23cf751b-032e-4dd7-84b2-38057036b571'),  -- Lurpak Butter
  (7,'c7a7aa62-1be2-4f1f-bedf-72be278a971a'),  -- Cathedral City Mature
  (8,'5139c0a1-a9df-4a09-95b4-b5d39cac1779'),  -- Weetabix
  (9,'a3384dff-cb1e-4879-9165-f017811842ac'),  -- FAGE Total 0%
  (10,'5f939585-f196-4fa0-95f3-aa4fe4aadac5'), -- Hovis White
  (11,'d6e5de08-c5a8-46d1-ad6f-e8feec720bb9'), -- Warburtons Bagels
  (12,'b3b87d58-2b23-4cfa-85d4-2ad61c9b7194'), -- Birds Eye Chicken Dippers
  (13,'7e277040-a569-49a3-8ccd-668849c768c6'), -- Pringles Paprika
  (14,'ad794e07-2889-441b-9ab5-3c0178c256df'), -- Quorn Mince
  (15,'3e6183f0-6fe7-4c41-9b76-3f855b486c9f'), -- Oatly Whole
  (16,'b1fcebc0-8dec-472c-9fe9-0d2f2f0d1d0c'), -- Philadelphia
  (17,'5f2bf63c-cc25-45df-8668-ddc07385d168'), -- Red Bull
  (18,'9178681c-1389-4b64-b0f7-176ef5170cc1'), -- Kit Kat
  (19,'2ce36306-20a3-4a3a-a29c-643079554c69'), -- Robinsons Orange Squash
  (20,'a1672503-acf0-4738-a548-c2471030fe62'), -- Hellmann's Mayonnaise
  (21,'30886629-e78d-4c4e-925b-d0d3af6fb77b'), -- Lucozade Energy
  (22,'2819d377-eb24-4538-9f4d-141f7a843999'), -- Doritos Mild Salsa
  (23,'3861da8b-f5a2-49ba-80da-cbf1967a6208'), -- Müller Rice
  (24,'87e1f33c-4397-4758-bf29-2a8942f62a64')  -- Innocent Apple Juice
) AS f(rank, id)
WHERE p.id = f.id::uuid;
