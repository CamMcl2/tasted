-- ═══════════════════════════════════════════════════════════════════════════
-- Migration 005: product index clean-up + richer reviews
--  * one canonical category list (old value kept in category_legacy)
--  * new products are categorised automatically on insert
--  * reviews get taste-profile sliders (attributes), would-buy-again, store,
--    price paid and quick tags; products get the aggregated stats
--  * ranked search via search_products()
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Canonical categories ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION tasted_category(p_name text, p_brand text, p_category text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $fn$
SELECT CASE
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(peanut butter|almond butter|nut butter|biscoff spread|chocolate spread|hazelnut spread|nutella)\M' THEN 'Spreads & Preserves'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(salad cream|mayonnaise|ketchup|brown sauce)\M' THEN 'Sauces & Condiments'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(hot chocolate|milkshakes?|coconut water|iced coffee|coffee drink)\M' THEN 'Drinks'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(beer|lager|ale|stout|cider|wine|prosecco|champagne|gin|vodka|whisky|whiskey|rum|brandy|liqueur|pimms|hard seltzer)\M' THEN 'Alcohol'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(vegan|plant[- ]based|quorn|tofu|tempeh|oatly|alpro|oat drink|almond drink|soya drink|soy drink|oat milk|almond milk|soya milk|coconut drink|meat[- ]free|no[- ]beef|no[- ]chicken|vegetarian)\M' THEN 'Plant-based'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(biscuits?|digestives?|cookies?|hobnobs?|shortbread|cakes?|brownies?|muffins?|flapjacks?|wafers?|jaffa|rich tea|custard creams?|bourbons?|oreo|teacakes?|cupcakes?|doughnuts?|donuts?|swiss roll|tarts?)\M' THEN 'Biscuits & Cakes'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(cereals?|granola|muesli|porridge|oats|cornflakes|weetabix|shreddies|cheerios|bran flakes|crunchy nut|rice krispies|coco pops|frosties|special k|bisks|hoops|bran flakes|shredded wheat|flakes|wheaties|chocapic)\M' THEN 'Breakfast & Cereal'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(chocolate|choc|sweets|haribo|fudge|toffee|jelly|gummy|gummies|mints?|candy|lollipops?|marshmallows?|maltesers|kitkat|twix|dairy milk|buttons|truffles?|caramels?|liquorice)\M' THEN 'Chocolate & Sweets'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(cheese|cheddar|mozzarella|brie|parmesan|parmigiano|grana padano|halloumi|feta|stilton|camembert|gouda|edam|red leicester|wensleydale|mascarpone|ricotta|paneer|emmental|gruyere)\M' THEN 'Cheese'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(crisps|pringles|popcorn|peanuts|cashews|almonds|nuts|pretzels?|tortilla chips|doritos|walkers|hula hoops|quavers|wotsits|monster munch|kettle chips|rice cakes|crackers?|oatcakes|snack|bars?|protein bar|cereal bar|trail mix|pork scratchings|bombay mix)\M' THEN 'Snacks & Crisps'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(frozen|ice cream|ice lolly|lollies|oven chips|fish fingers|sorbet|gelato|magnum|cornetto|ben ?& ?jerry|haagen|waffles|potato smiles)\M' THEN 'Frozen'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(milk|yogh?urts?|cream|butter|eggs?|kefir|skyr|fromage frais|creme fraiche|custard|lurpak|cravendale|actimel|petits filous)\M' THEN 'Dairy & Eggs'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(water|juice|cola|coke|pepsi|lemonade|squash|smoothies?|tea|teabags|coffee|espresso|drink|soda|tonic|energy|fanta|sprite|irn[- ]bru|lucozade|ribena|tango|oasis|robinsons|cordial|kombucha|redbull|red bull|monster|shake|horlicks|ovaltine|hot chocolate|latte|cappuccino|nescafe|kenco|yorkshire tea|pg tips|twinings|innocent)\M' THEN 'Drinks'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(chicken|beef|pork|bacon|ham|sausages?|lamb|turkey|mince|chorizo|salami|pepperoni|steak|burgers?|meatballs|gammon|duck|prosciutto|pate|black pudding|hot dogs?|frankfurters?)\M' THEN 'Meat & Poultry'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(salmon|tuna|cod|haddock|prawns?|mackerel|sardines?|fish|seafood|crab|anchov(y|ies)|kippers?|trout|scampi|mussels|squid|calamari)\M' THEN 'Fish & Seafood'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(ready meal|lasagne|lasagna|curry|tikka|korma|masala|biryani|pies?|pizzas?|quiche|cottage pie|shepherd|risotto|macaroni|mac ?n|pasta bake|chilli con|stir fry|dumplings|gyoza|sushi|sandwich|wrap meal|pot noodle|meal for one|soups?|dal|dhal|daal|kimchi|jackets)\M' THEN 'Ready Meals'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(bread|loaf|bagels?|croissants?|crumpets?|wraps?|rolls|baguettes?|pittas?|pitta|naans?|brioche|sourdough|ciabatta|focaccia|english muffins|scones?|pancakes|hot cross|tortillas|flatbreads?|bagel thins|kingsmill|warburtons|hovis|soft white|thins)\M' THEN 'Bakery'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(pasta|spaghetti|penne|fusilli|linguine|tagliatelle|macaroni|rice|noodles?|couscous|quinoa|bulgur|lentils|flour|polenta|gnocchi|ravioli|tortellini|orzo|seeds|linseed|flax)\M' THEN 'Pasta, Rice & Grains'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(sauce|ketchup|mayo|mayonnaise|mustard|vinegar|dressing|pesto|gravy|salsa|relish|chutney|stock|oil|seasoning|spices?|herbs|paste|dip|hummus|houmous|tzatziki|guacamole|marinade|bisto|oxo|soy|sriracha|tabasco|piccalilli|salad cream|pickles?)\M' THEN 'Sauces & Condiments'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(jam|marmalade|peanut butter|spread|honey|nutella|marmite|curd|syrup|conserve|biscoff spread|treacle)\M' THEN 'Spreads & Preserves'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(baked beans|beans|tinned|canned|chopped tomatoes|passata|sweetcorn|chickpeas|olives|tins?)\M' THEN 'Tins & Jars'
  WHEN lower(p_name || ' ' || coalesce(p_brand,'')) ~* '\m(apples?|bananas?|tomato(es)?|potato(es)?|salad|spinach|berries|strawberr(y|ies)|blueberr(y|ies)|raspberr(y|ies)|grapes|oranges?|lemons?|limes?|carrots?|onions?|avocados?|broccoli|peppers?|cucumber|lettuce|mushrooms?|fruit|veg|vegetables|kale|leeks?|courgettes?|garlic|ginger|pears?|melon|mango|pineapple|raisins|sultanas|dates|apricots)\M' THEN 'Fruit & Veg'
  WHEN p_category IN ('Spreads & Preserves', 'Sauces & Condiments', 'Drinks', 'Alcohol', 'Plant-based', 'Biscuits & Cakes', 'Breakfast & Cereal', 'Chocolate & Sweets', 'Cheese', 'Snacks & Crisps', 'Frozen', 'Dairy & Eggs', 'Drinks', 'Meat & Poultry', 'Fish & Seafood', 'Ready Meals', 'Bakery', 'Pasta, Rice & Grains', 'Sauces & Condiments', 'Spreads & Preserves', 'Tins & Jars', 'Fruit & Veg', 'Other') THEN p_category
  WHEN p_category = 'Beverages' THEN 'Other'
  WHEN p_category = 'Drinks' THEN 'Drinks'
  WHEN p_category = 'Snacks' THEN 'Snacks & Crisps'
  WHEN p_category = 'Dairy' THEN 'Dairy & Eggs'
  WHEN p_category = 'Yogurts' THEN 'Dairy & Eggs'
  WHEN p_category = 'Eggs' THEN 'Dairy & Eggs'
  WHEN p_category = 'Condiments' THEN 'Sauces & Condiments'
  WHEN p_category = 'Biscuits' THEN 'Biscuits & Cakes'
  WHEN p_category = 'Meat' THEN 'Meat & Poultry'
  WHEN p_category = 'Cheese' THEN 'Cheese'
  WHEN p_category = 'Fish' THEN 'Fish & Seafood'
  WHEN p_category = 'Spreads' THEN 'Spreads & Preserves'
  WHEN p_category = 'Frozen' THEN 'Frozen'
  WHEN p_category = 'Bakery' THEN 'Bakery'
  WHEN p_category = 'Chocolate' THEN 'Chocolate & Sweets'
  WHEN p_category = 'Confectionery' THEN 'Chocolate & Sweets'
  WHEN p_category = 'Cereals' THEN 'Breakfast & Cereal'
  WHEN p_category = 'Pasta' THEN 'Pasta, Rice & Grains'
  WHEN p_category = 'Soups' THEN 'Ready Meals'
  WHEN p_category = 'Pizzas' THEN 'Ready Meals'
  WHEN p_category = 'Vegetables' THEN 'Fruit & Veg'
  WHEN p_category = 'Fruit' THEN 'Fruit & Veg'
  WHEN p_category = 'Semi skimmed milks' THEN 'Dairy & Eggs'
  WHEN p_category = 'Whole milks' THEN 'Dairy & Eggs'
  WHEN p_category = 'Maple syrups' THEN 'Spreads & Preserves'
  WHEN p_category = 'Protein bars' THEN 'Snacks & Crisps'
  WHEN p_category = 'Protein shakes' THEN 'Drinks'
  WHEN p_category = 'Protein powders' THEN 'Other'
  WHEN p_category = 'Groceries' THEN 'Other'
  WHEN p_category = 'Ready Meals' THEN 'Ready Meals'
  WHEN p_category = 'Fruit & Veg' THEN 'Fruit & Veg'
  WHEN p_category = 'Vegetarian' THEN 'Plant-based'
  ELSE 'Other' END
$fn$;

ALTER TABLE products ADD COLUMN IF NOT EXISTS category_legacy TEXT;
UPDATE products SET category_legacy = category WHERE category_legacy IS NULL;
UPDATE products SET category = tasted_category(name, brand, category_legacy);

CREATE OR REPLACE FUNCTION products_set_category()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
  IF NEW.category IS NULL OR NEW.category NOT IN ('Spreads & Preserves', 'Sauces & Condiments', 'Drinks', 'Alcohol', 'Plant-based', 'Biscuits & Cakes', 'Breakfast & Cereal', 'Chocolate & Sweets', 'Cheese', 'Snacks & Crisps', 'Frozen', 'Dairy & Eggs', 'Drinks', 'Meat & Poultry', 'Fish & Seafood', 'Ready Meals', 'Bakery', 'Pasta, Rice & Grains', 'Sauces & Condiments', 'Spreads & Preserves', 'Tins & Jars', 'Fruit & Veg', 'Other') THEN
    NEW.category_legacy := COALESCE(NEW.category_legacy, NEW.category);
    NEW.category := tasted_category(NEW.name, NEW.brand, NEW.category);
  END IF;
  NEW.name := btrim(regexp_replace(NEW.name, '\s+', ' ', 'g'));
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_products_category ON products;
CREATE TRIGGER trg_products_category
  BEFORE INSERT OR UPDATE OF name, category ON products
  FOR EACH ROW EXECUTE FUNCTION products_set_category();

-- ── 2. Richer reviews ──────────────────────────────────────────────────────
-- attributes: {"sweetness": -2..2, ...} on a just-about-right scale
--   -2 = much too little, 0 = just right, +2 = much too much. Missing key = N/A.
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS attributes      JSONB        NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS would_buy_again BOOLEAN,
  ADD COLUMN IF NOT EXISTS store           TEXT,
  ADD COLUMN IF NOT EXISTS price_paid      NUMERIC(7,2) CHECK (price_paid IS NULL OR price_paid >= 0),
  ADD COLUMN IF NOT EXISTS tags            TEXT[]       NOT NULL DEFAULT '{}';

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS attribute_stats JSONB   NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS buy_again_pct   INTEGER,
  ADD COLUMN IF NOT EXISTS stores          TEXT[]  NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS avg_price       NUMERIC(7,2),
  ADD COLUMN IF NOT EXISTS top_tags        TEXT[]  NOT NULL DEFAULT '{}';

UPDATE products SET stores = ARRAY[supermarket]
  WHERE supermarket IS NOT NULL AND supermarket <> '' AND stores = '{}';

CREATE INDEX IF NOT EXISTS idx_products_stores ON products USING GIN (stores);
CREATE INDEX IF NOT EXISTS idx_products_category_reviews ON products (category, review_count DESC);

-- ── 3. Aggregate trigger (replaces 003's version) ──────────────────────────
CREATE OR REPLACE FUNCTION update_product_score()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  v_pid UUID := COALESCE(NEW.product_id, OLD.product_id);
BEGIN
  UPDATE products p SET
    avg_taste           = s.avg_taste,
    avg_value           = s.avg_value,
    avg_quality         = s.avg_quality,
    score               = ROUND((s.avg_taste + s.avg_value + s.avg_quality) / 3, 2),
    review_count        = s.n,
    weekly_review_count = s.weekly,
    is_trending         = s.weekly > 0,
    buy_again_pct       = s.buy_again_pct,
    avg_price           = s.avg_price,
    attribute_stats     = COALESCE(a.stats, '{}'::jsonb),
    top_tags            = COALESCE(t.tags, '{}'),
    stores              = (SELECT COALESCE(array_agg(DISTINCT x ORDER BY x), '{}') FROM unnest(
                            COALESCE(st.stores, '{}') ||
                            CASE WHEN p.supermarket IS NOT NULL AND p.supermarket <> '' THEN ARRAY[p.supermarket] ELSE '{}' END
                          ) x),
    enrichment_status   = 'pending'
  FROM
    (SELECT
       COALESCE(AVG(taste_rating),   0)::NUMERIC(3,2) AS avg_taste,
       COALESCE(AVG(value_rating),   0)::NUMERIC(3,2) AS avg_value,
       COALESCE(AVG(quality_rating), 0)::NUMERIC(3,2) AS avg_quality,
       COUNT(*)::INT AS n,
       COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days')::INT AS weekly,
       ROUND(100.0 * COUNT(*) FILTER (WHERE would_buy_again)
             / NULLIF(COUNT(would_buy_again), 0))::INT AS buy_again_pct,
       AVG(price_paid)::NUMERIC(7,2) AS avg_price
     FROM reviews WHERE product_id = v_pid) s,
    LATERAL (
      SELECT jsonb_object_agg(k, jsonb_build_object(
               'n',    cnt,
               'avg',  ROUND(av, 2),
               'dist', dist)) AS stats
      FROM (
        SELECT e.key AS k,
               COUNT(*) AS cnt,
               AVG(e.value::numeric) AS av,
               jsonb_build_array(
                 COUNT(*) FILTER (WHERE e.value::numeric <= -1.5),
                 COUNT(*) FILTER (WHERE e.value::numeric > -1.5 AND e.value::numeric <= -0.5),
                 COUNT(*) FILTER (WHERE e.value::numeric > -0.5 AND e.value::numeric <  0.5),
                 COUNT(*) FILTER (WHERE e.value::numeric >= 0.5 AND e.value::numeric <  1.5),
                 COUNT(*) FILTER (WHERE e.value::numeric >= 1.5)) AS dist
        FROM reviews r, jsonb_each(r.attributes) e
        WHERE r.product_id = v_pid AND jsonb_typeof(e.value) = 'number'
        GROUP BY e.key
      ) x
    ) a,
    LATERAL (
      SELECT array_agg(tag ORDER BY c DESC, tag) AS tags FROM (
        SELECT tag, COUNT(*) c FROM reviews r, unnest(r.tags) tag
        WHERE r.product_id = v_pid GROUP BY tag ORDER BY c DESC, tag LIMIT 5) y
    ) t,
    LATERAL (
      SELECT array_agg(DISTINCT store) AS stores FROM reviews
      WHERE product_id = v_pid AND store IS NOT NULL AND store <> ''
    ) st
  WHERE p.id = v_pid;

  RETURN COALESCE(NEW, OLD);
END;
$fn$;

DROP TRIGGER IF EXISTS trg_review_score ON reviews;
CREATE TRIGGER trg_review_score
  AFTER INSERT OR UPDATE OR DELETE ON reviews
  FOR EACH ROW EXECUTE FUNCTION update_product_score();

-- Re-run the aggregate for products that already have reviews
UPDATE reviews SET attributes = attributes WHERE id IN (
  SELECT DISTINCT ON (product_id) id FROM reviews ORDER BY product_id, created_at DESC);

-- ── 4. Ranked search ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION search_products(
  q          text DEFAULT '',
  p_store    text DEFAULT '',
  p_category text DEFAULT '',
  p_limit    int  DEFAULT 30,
  p_offset   int  DEFAULT 0
) RETURNS SETOF products
LANGUAGE sql STABLE SET search_path = public AS $fn$
  SELECT p.* FROM products p
  WHERE (COALESCE(q, '') = ''
         OR p.name  ILIKE '%' || q || '%'
         OR p.brand ILIKE '%' || q || '%'
         OR word_similarity(q, p.name || ' ' || COALESCE(p.brand, '')) > 0.45)
    AND (COALESCE(p_store, '') = '' OR p_store = ANY(p.stores))
    AND (COALESCE(p_category, '') = '' OR p.category = p_category)
  ORDER BY
    CASE WHEN COALESCE(q, '') <> '' AND p.name ILIKE q || '%' THEN 0 ELSE 1 END,
    CASE WHEN COALESCE(q, '') <> '' THEN word_similarity(q, p.name || ' ' || COALESCE(p.brand, '')) ELSE 0 END DESC,
    p.review_count DESC NULLS LAST,
    (p.image_url IS NOT NULL) DESC,
    p.name
  LIMIT LEAST(GREATEST(p_limit, 1), 100) OFFSET GREATEST(p_offset, 0);
$fn$;

GRANT EXECUTE ON FUNCTION search_products(text, text, text, int, int) TO anon, authenticated;
