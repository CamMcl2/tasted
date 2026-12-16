-- Migration 008: better aisles, own-label tagging, supermarket fresh produce
--
-- 1. tasted_category() v2: plural-safe rules, brand rules for drinks/soups/jams, and a
--    fruit & veg rule that ignores flavours ("strawberry protein", "orange chocolate").
--    The original Open Food Facts category (category_legacy) now wins over a fruit word.
--    Only products that came from Open Food Facts (category_legacy set) are re-sorted.
-- 2. Own-label products are tagged with their supermarket in stores[] (Tesco, Aldi's
--    Specially Selected, Lidl's Milbona…), so the store filter finds them.
-- 3. Each big supermarket gets its own loose fruit & veg to review (Tesco Bananas,
--    Sainsbury's Bananas…). No barcode; found by search or the Fruit & Veg aisle.

CREATE OR REPLACE FUNCTION tasted_category(p_name text, p_brand text, p_category text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $fn$
DECLARE
  nb text := COALESCE(p_name,'') || ' ' || COALESCE(p_brand,'');
  n text := COALESCE(p_name,'');
  c text := p_category;
BEGIN
RETURN CASE
  WHEN nb ~* '\m(oven chips|fish fingers|potato smiles|smiles|frozen chips|chunky chips|crinkle cut chips|straight cut chips|steak cut chips|french fries|fries|hash browns?|strong roots|ice cream|ice lolly|sorbet)\M' THEN 'Frozen'
  WHEN nb ~* '\m(huel|cawston( press)?|plenish|bottle green|rose''?s|rubicon|belvoir( farm)?|tropicana|rocks|teisseire|vit-hit|presse|elderflower|apple (&|and) blackcurrant|pressé|plj|whey|optimum nutrition)\M' THEN 'Drinks'
  WHEN nb ~* '\m(baxters|tideford( organics)?|carrot (and|&) coriander|veggie goodness)\M' THEN 'Ready Meals'
  WHEN nb ~* '\m(hartley''?s|bonne maman (strawberry|raspberry|apricot|cherry|blackcurrant)|seedless jam)\M' THEN 'Spreads & Preserves'
  WHEN nb ~* '\m(fruit (&|and|''?n''?) fibre|oat so simple|red fruit benefit)\M' THEN 'Breakfast & Cereal'
  WHEN nb ~* '\m(mashed avocado|breakfast avocado|holy moly|pickled|bruschetta|kimchi)\M' THEN 'Sauces & Condiments'
  WHEN nb ~* '\m(pappardelle)\M' THEN 'Pasta, Rice & Grains'
  WHEN nb ~* '\m(crisps|tortilla chips|potato chips|kettle chips|vegetable chips|salt (and|&) (cider )?vinegar|cider vinegar chips|popchips)\M' THEN 'Snacks & Crisps'
  WHEN nb ~* '\m(vinegar)\M' THEN 'Sauces & Condiments'
  WHEN nb ~* '\m(peanut butter|almond butter|nut butter|biscoff spread|chocolate spread|hazelnut spread|nutella)\M' THEN 'Spreads & Preserves'
  WHEN nb ~* '\m(salad cream|mayonnaise|ketchup|brown sauce|tomato pur[ée]e|stuffing( mix)?)\M' THEN 'Sauces & Condiments'
  WHEN nb ~* '\m(hot chocolate|milkshakes?|coconut water|iced coffee|coffee drinks?|shots?|spritz|sirop|cordials?|capri[- ]sun)\M' THEN 'Drinks'
  WHEN nb ~* '\m(beers?|lagers?|ales?|stouts?|ciders?|wines?|prosecco|champagne|gin|vodka|whisky|whiskey|rum|brandy|liqueurs?|pimms|hard seltzers?)\M' THEN 'Alcohol'
  WHEN nb ~* '\m(vegan|plant[- ]based|quorn|tofu|tempeh|oatly|alpro|oat drinks?|almond drinks?|soya drinks?|soy drinks?|oat milk|almond milk|soya milk|coconut drinks?|meat[- ]free|no[- ]beef|no[- ]chicken|vegetarian)\M' THEN 'Plant-based'
  WHEN nb ~* '\m(biscuits?|digestives?|cookies?|hobnobs?|shortbread|cakes?|brownies?|muffins?|flapjacks?|wafers?|jaffa|rich tea|custard creams?|bourbons?|oreos?|teacakes?|cupcakes?|doughnuts?|donuts?|swiss rolls?|tarts?|bakes|soft bakes|breakfast bakes|oatcakes?|belvita)\M' THEN 'Biscuits & Cakes'
  WHEN nb ~* '\m(cereals?|granola|muesli|porridge|oats|cornflakes|weetabix|shreddies|cheerios|bran flakes|crunchy nut|rice krispies|coco pops|frosties|special k|bisks|hoops|shredded wheat|flakes|wheaties|chocapic|fruit ?''?n''? ?fibre|wheats|country crisp|oat boosts)\M' THEN 'Breakfast & Cereal'
  WHEN nb ~* '\m(chocolate|choc|cocoa|sweets|haribo|fudge|toffee|jelly|jellies|gummy|gummies|mints?|candy|lollipops?|marshmallows?|maltesers|kitkat|twix|dairy milk|buttons|truffles?|caramels?|liquorice|terry''?s)\M' THEN 'Chocolate & Sweets'
  WHEN nb ~* '\m(cheese (and|&) onion|tangy cheese|cheesy)\M' AND nb ~* '\m(crisps|pringles|doritos|walkers|snacks?|puffs|corn chips|wotsits|tortilla chips|chips)\M' THEN 'Snacks & Crisps'
  WHEN nb ~* '\m(cheese|cheddar|mozzarella|brie|parmesan|parmigiano|grana padano|halloumi|feta|stilton|camembert|gouda|edam|red leicester|wensleydale|mascarpone|ricotta|paneer|emmental|gruyere)\M' THEN 'Cheese'
  WHEN nb ~* '\m(crisps|chips|pringles|popcorn|peanuts|cashews|almonds|nuts|pretzels?|tortilla chips|doritos|walkers|hula hoops|quavers|wotsits|monster munch|kettle|rice cakes|crackers?|crispbreads?|ryvita|snacks?|bars?|protein bars?|cereal bars?|trail mix|pork scratchings|bombay mix|yoyos|bear|nakd|graze|bites|protein balls|energy balls|popchips|pom-bear|fruit (and|&) nut)\M' THEN 'Snacks & Crisps'
  WHEN nb ~* '\m(frozen|ice cream|ice lolly|lollies|oven chips|fish fingers|sorbet|gelato|magnum|cornetto|ben ?& ?jerry|haagen|waffles|potato smiles|glace)\M' THEN 'Frozen'
  WHEN nb ~* '\m(milk|yogh?urts?|yougurt|cream|butter|eggs?|kefir|skyr|fromage frais|creme fraiche|custard|lurpak|cravendale|actimel|petits filous|corners?|protein pots?)\M' THEN 'Dairy & Eggs'
  WHEN nb ~* '\m(water|juices?|cola|coke|pepsi|lemonade|squash|smoothies?|tea|teabags|coffee|espresso|drinks?|soda|tonic|energy|fanta|sprite|irn[- ]bru|lucozade|ribena|tango|oasis|robinsons|cordial|kombucha|redbull|red bull|monster|shakes?|horlicks|ovaltine|latte|cappuccino|nescafe|kenco|yorkshire tea|pg tips|twinings|innocent)\M' THEN 'Drinks'
  WHEN nb ~* '\m(chicken|beef|pork|bacon|ham|sausages?|lamb|turkey|mince|chorizo|salami|pepperoni|steak|burgers?|meatballs|gammon|duck|prosciutto|pate|black pudding|hot dogs?|frankfurters?|jerky)\M' THEN 'Meat & Poultry'
  WHEN nb ~* '\m(salmon|tuna|cod|haddock|prawns?|mackerel|sardines?|fish|seafood|crab|anchov(y|ies)|kippers?|trout|scampi|mussels|squid|calamari)\M' THEN 'Fish & Seafood'
  WHEN nb ~* '\m(ready meals?|lasagne|lasagna|curry|curries|tikka|korma|masala|biryani|pies?|pizzas?|quiche|cottage pie|shepherd|risotto|macaroni|mac ?n|pasta bake|chilli con|stir fry|dumplings|gyoza|sushi|sandwich(es)?|pot noodle|meal for one|soups?|dal|dhal|daal|spanish tortilla|potato tortilla|omelette|pakoras?|bhajis?|samosas?|grains with)\M' THEN 'Ready Meals'
  WHEN nb ~* '\m(breads?|loaf|bagels?|croissants?|crumpets?|wraps?|rolls|baguettes?|pittas?|naans?|brioche|sourdough|ciabatta|focaccia|english muffins|scones?|pancakes|hot cross|tortillas|flatbreads?|bagel thins|kingsmill|warburtons|hovis|soft white|thins)\M' THEN 'Bakery'
  WHEN nb ~* '\m(pasta|spaghetti|penne|fusilli|linguine|tagliatelle|macaroni|rice|noodles?|couscous|quinoa|bulgur|lentils|flour|polenta|gnocchi|ravioli|tortellini|orzo|seeds|linseed|flax|freekeh)\M' THEN 'Pasta, Rice & Grains'
  WHEN nb ~* '\m(sauces?|ketchup|mayo|mayonnaise|mustard|vinegar|dressings?|pesto|gravy|salsa|relish|chutney|stock|oil|seasoning|spices?|herbs|paste|purees?|pur[ée]e|dips?|hummus|houmous|houous|tzatziki|guacamole|marinade|bisto|oxo|soy|sriracha|tabasco|piccalilli|salad cream|pickles?|sauerkraut|smashed avocado|crispy onions|chopped garlic|lazy|toppers?)\M' THEN 'Sauces & Condiments'
  WHEN nb ~* '\m(jam|marmalade|peanut butter|spreads?|honey|nutella|marmite|curd|syrups?|conserve|preserves?|biscoff spread|treacle|fruit spread)\M' THEN 'Spreads & Preserves'
  WHEN nb ~* '\m(baked beans|beans|tinned|canned|chopped tomatoes|plum tomatoes|peeled tomatoes|cherry tomatoes|passata|sweetcorn|chickpeas|olives|tins?|antipast[oi]|sun-?dried tomato(es)?|sundried tomato(es)?|bean salad)\M' THEN 'Tins & Jars'
  WHEN c = 'Snacks' THEN 'Snacks & Crisps'
  WHEN c = 'Dairy' THEN 'Dairy & Eggs'
  WHEN c = 'Yogurts' THEN 'Dairy & Eggs'
  WHEN c = 'Biscuits' THEN 'Biscuits & Cakes'
  WHEN c = 'Condiments' THEN 'Sauces & Condiments'
  WHEN c = 'Frozen' THEN 'Frozen'
  WHEN c = 'Juice' THEN 'Drinks'
  WHEN c = 'Cereals' THEN 'Breakfast & Cereal'
  WHEN c = 'Chocolate' THEN 'Chocolate & Sweets'
  WHEN c = 'Confectionery' THEN 'Chocolate & Sweets'
  WHEN c = 'Meat' THEN 'Meat & Poultry'
  WHEN c = 'Fish' THEN 'Fish & Seafood'
  WHEN c = 'Cheese' THEN 'Cheese'
  WHEN c = 'Spreads' THEN 'Spreads & Preserves'
  WHEN c = 'Bakery' THEN 'Bakery'
  WHEN n ~* '\m(apples?|bananas?|tomato(es)?|potato(es)?|salad|spinach|berries|strawberr(y|ies)|blueberr(y|ies)|raspberr(y|ies)|grapes|oranges?|lemons?|limes?|carrots?|onions?|avocados?|broccoli|peppers?|cucumbers?|lettuce|mushrooms?|fruits?|veg|vegetables|kale|leeks?|courgettes?|garlic|ginger|pears?|melons?|mango(es)?|pineapples?|raisins|sultanas|dates|apricots|cauliflower|parsnips?|sprouts|cabbage|beetroot|celery|plums?|kiwis?|clementines?|satsumas?|nectarines?|peaches|cherries|figs|prunes)\M' AND n !~* '\m(flavou?re?d?|protein|bar|bars|bakes?|bites|balls|shot|shots|spritz|sirop|syrup|stuffing|soup|tortilla|pakora|houmous|hummus|kraut|sauerkraut|topper|yoghurt|yogurt|juice|drink|smoothie|squash|jam|preserve|crisps|chips|snacks?|corner|ice|sorbet|cake|biscuit|cereal|wheats|muesli|granola|oatcake|crispbread)\M' THEN 'Fruit & Veg'
  WHEN c IN ('Spreads & Preserves', 'Sauces & Condiments', 'Drinks', 'Alcohol', 'Plant-based', 'Biscuits & Cakes', 'Breakfast & Cereal', 'Chocolate & Sweets', 'Cheese', 'Snacks & Crisps', 'Frozen', 'Dairy & Eggs', 'Meat & Poultry', 'Fish & Seafood', 'Ready Meals', 'Bakery', 'Pasta, Rice & Grains', 'Tins & Jars', 'Other') THEN c
  WHEN c = 'Beverages' THEN 'Other'
  WHEN c = 'Drinks' THEN 'Drinks'
  WHEN c = 'Eggs' THEN 'Dairy & Eggs'
  WHEN c = 'Pasta' THEN 'Pasta, Rice & Grains'
  WHEN c = 'Soups' THEN 'Ready Meals'
  WHEN c = 'Pizzas' THEN 'Ready Meals'
  WHEN c = 'Vegetables' THEN 'Fruit & Veg'
  WHEN c = 'Fruit' THEN 'Fruit & Veg'
  WHEN c = 'Semi skimmed milks' THEN 'Dairy & Eggs'
  WHEN c = 'Whole milks' THEN 'Dairy & Eggs'
  WHEN c = 'Maple syrups' THEN 'Spreads & Preserves'
  WHEN c = 'Protein bars' THEN 'Snacks & Crisps'
  WHEN c = 'Protein shakes' THEN 'Drinks'
  WHEN c = 'Protein powders' THEN 'Other'
  WHEN c = 'Groceries' THEN 'Other'
  WHEN c = 'Ready Meals' THEN 'Ready Meals'
  WHEN c = 'Fruit & Veg' THEN 'Fruit & Veg'
  WHEN c = 'Vegetarian' THEN 'Plant-based'
  WHEN c = 'Microwave meals' THEN 'Ready Meals'
  WHEN c = 'Refrigerated soups' THEN 'Ready Meals'
  WHEN c = 'Stuffing' THEN 'Sauces & Condiments'
  WHEN c = 'Canned mixed beans' THEN 'Tins & Jars'
  ELSE 'Other' END;
END;
$fn$;

UPDATE products SET category = tasted_category(name, brand, category_legacy)
WHERE category_legacy IS NOT NULL
  AND category IS DISTINCT FROM tasted_category(name, brand, category_legacy);

ALTER TABLE products ADD COLUMN IF NOT EXISTS is_own_label boolean NOT NULL DEFAULT false;
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_fresh boolean NOT NULL DEFAULT false;

UPDATE products SET supermarket = 'Tesco', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Tesco']) x)
  WHERE brand ~* '^\s*(tesco|stockwell|hearty food co|ms molly|grower''?s harvest|creamfields|eastman''?s|bay fishmongers|willow farms|boswell farms|redmere farm|rosedene farms)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Sainsbury''s', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Sainsbury''s']) x)
  WHERE brand ~* '^\s*(sainsbury''?s?|taste the difference|by sainsbury)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Asda', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Asda']) x)
  WHERE brand ~* '^\s*(asda|just essentials|extra special)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Morrisons', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Morrisons']) x)
  WHERE brand ~* '^\s*(morrisons|the best|savers)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Waitrose', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Waitrose']) x)
  WHERE brand ~* '^\s*(waitrose|duchy organic|no\.? ?1)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'M&S', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['M&S']) x)
  WHERE brand ~* '^\s*(m ?& ?s|m and s|marks (and|&) spencer|percy pig|count on us)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Aldi', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Aldi']) x)
  WHERE brand ~* '^\s*(aldi|specially selected|everyday essentials|harvest morn|mamia|cowbelle|emporium|snackrite|brooklea|dairyfine|bramwells|worldwide foods|grandessa|the fishmonger|ashfield farm|village bakery|nature''?s pick|cucina|four seasons|the deli|alcafe|moser roth|merevale|holly lane|power force)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Lidl', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Lidl']) x)
  WHERE brand ~* '^\s*(lidl|deluxe|milbona|alesto|crownfield|belbake|freshona|vemondo|solevita|chef select|oaklands|baresa|j\.? ?d\.? gross|tower gate|snack day|kania|vitasia|combino|pilos|sondey|fin carré|favorina|kingsway|lupilu|fairglen|birchwood|vitafit|trattoria alfredo|eridanous)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Co-op', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Co-op']) x)
  WHERE brand ~* '^\s*(co-?op|irresistible)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Iceland', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Iceland']) x)
  WHERE brand ~* '^\s*(iceland)\M' AND COALESCE(supermarket, '') = '';
UPDATE products SET supermarket = 'Ocado', is_own_label = true,
  stores = (SELECT array_agg(DISTINCT x ORDER BY x) FROM unnest(COALESCE(stores,'{}') || ARRAY['Ocado']) x)
  WHERE brand ~* '^\s*(ocado)\M' AND COALESCE(supermarket, '') = '';


INSERT INTO products (name, brand, category, stores, supermarket, is_own_label, is_fresh)
SELECT f.name, sh.shop, 'Fruit & Veg', ARRAY[sh.shop], sh.shop, true, true
FROM unnest(ARRAY['Bananas', 'Braeburn Apples', 'Pink Lady Apples', 'Gala Apples', 'Conference Pears', 'Easy Peeler Clementines', 'Seedless Red Grapes', 'Seedless Green Grapes', 'Strawberries', 'Blueberries', 'Raspberries', 'Ripe & Ready Avocados', 'Mango', 'Pineapple', 'Lemons', 'Vine Tomatoes', 'Cherry Tomatoes', 'Cucumber', 'Iceberg Lettuce', 'Baby Spinach', 'Broccoli', 'Carrots', 'Brown Onions', 'Maris Piper Potatoes', 'Sweet Potatoes', 'Mixed Peppers', 'Closed Cup Mushrooms', 'Garlic']) AS f(name)
CROSS JOIN unnest(ARRAY['Tesco', 'Sainsbury''s', 'Asda', 'Morrisons', 'Aldi', 'Lidl', 'M&S', 'Waitrose', 'Co-op']) AS sh(shop)
WHERE NOT EXISTS (
  SELECT 1 FROM products p WHERE p.is_fresh AND p.name = f.name AND p.brand = sh.shop);

-- Hand fixes the rules can't sensibly catch
UPDATE products SET category = v.cat FROM (VALUES
 ('Raspberry Seedless','Spreads & Preserves'),('CBD Infused - Peach Ginger','Drinks'),('Classic Strawberry','Dairy & Eggs'),
 ('Roasted Sweet Potato, Coconut and Chilli','Ready Meals'),('red pepper fetabites','Cheese'),('Cool Fruits Pomme Banane','Snacks & Crisps')) v(n, cat)
WHERE products.name = v.n AND products.category = 'Fruit & Veg';
