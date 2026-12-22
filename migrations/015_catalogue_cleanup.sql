-- 015: catalogue clean-up after the Open Food Facts import. Data only; nothing is deleted.
--  1. Hides products that aren't food or drink, and labels that clearly aren't UK ones.
--  2. Ranks by UK popularity: Open Food Facts counts scans worldwide, so French water used to top
--     the list. Products sold in several countries have their count divided by the number of countries.
--  3. Moves misfiled products to the right aisle, and finds aisles for most of "Other".
--  4. Tidies names typed in ALL CAPS or all lower case.
-- To undo: hidden rows have non_uk_reason set by this file ('not food or drink', 'not a UK label'),
-- and the aisle each product had before is in category_before_015.

ALTER TABLE products ADD COLUMN IF NOT EXISTS category_before_015 text;

-- ── 1. Hide ────────────────────────────────────────────────────────────────
UPDATE products SET is_uk = false, non_uk_reason = 'not food or drink'
WHERE is_uk AND source = 'off' AND review_count = 0 AND featured_rank IS NULL AND category = 'Other'
  AND (name ~* '\m(shampoo|conditioner|body wash|hand ?wash|shower gel|deodorant|anti-?perspirant|moisturi[sz](er|ing)|cleanser|toothpaste|mouthwash|sun ?cream|sunscreen|face (wash|cream|mask)|hand cream|body (lotion|butter|cream|scrub)|soap|lip balm|serum|bleach|laundry|fabric|washing|dishwasher|surface|toilet|nappy|nappies|wipes|cat (food|litter)|dog (food|treats?)|kitten|puppy|vaisselle)\M'
       OR brand ~* '^(dove|cerave|nivea|colgate|oral-b|head & shoulders|garnier|l''or[ée]al|simple|sanex|radox|the ordinary|olay|neutrogena|aveeno|e45|sure|lynx|fairy|persil|ariel|dettol|pedigree|whiskas|felix|purina)$');

UPDATE products SET is_uk = false, non_uk_reason = 'not a UK label'
WHERE is_uk AND source = 'off' AND review_count = 0 AND featured_rank IS NULL
  AND (name ~ '[^\x01-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20BF\u2100-\u214F]'        -- not Latin script
       OR brand ~ '[\u0400-\u06FF\u4E00-\u9FFF]'
       OR name ~* '\m(eau|min[ée]rale|naturelle|d''olive|olijf|olijfolie|flocons|avoine|complets?|c[ée]r[ée]ales|poudre|ar[ôo]me|gehackte|tomaten(saft|sauce)?|gem[üu]se|vollkorn(brot)?|roggen|knusper(brot)?|fettarm|datteln|apfelsaft|konzentrat|nussmix|n[üu]sse|erdn[üu]sse|mandeldrink|haferdrink|wasser|mineralwasser|sojasauce|veganes?|paniert|geschnitten|scheiben|h[äa]hnchen|schinken|k[äa]se|milchreis|erdbeer|himbeer|kirsch|birne|passierte|tomates|pommes|poire|fraises?|framboises?|cerises?|p[êe]ches?|abricots?|l[ée]gumes|pois chiches|lentilles|riz|farine|beurre|cr[èe]merie|yaourt|yogur|bebida|avena|aceite|oliva virgen|virgen|aceitunas|azeitonas|pollo|arroz|galletas|tomate frito|mermelada|frambuesa|fresa|naranja|manzana|concentrado|soluble|biscotti al|succo|limone|pomodor[oi]|pelati|secchi|filetti|passata di|olio|prosciutto cotto|salamoia|verdi|di riso|farina|zucchero|biscuiti|ciocolata|lapte|br[âa]nz[ăa]|ser|[żz][óo][łl]ty|kie[łl]basa|og[óo]rki|chleb|piwo|napoj|napój|cukierki|czekolada|kakao z|sok z|appelsap|volle melk|melk|havermout|pindakaas|speculoos pasta|kaas|r[øo]kt|mj[øo]lk|havredryck|kaurahiutaleita|tomaatteja|chapelure|cola de|goût|fourr[ée]s?|croustillante?s?|tranches?|allum[ée]s|po[êe]l[ée]e|carr[ée]s?|noir d[ée]gustation|chocolat (en|noir|blanc|au))\M'
           AND name !~* '\m(pollo pesto|al pollo|arroz con|pommes frites sauce|prosciutto|aglio|san marzano|antipasti|melk(shake|y))\M'
       OR brand ~* '^(cristaline|sidi ali|poulain|yoplait)$' AND name !~* '\m(yop|petits filous|frubes)\M');

-- ── 2. UK popularity ───────────────────────────────────────────────────────
-- countries, barcodes (only the well-scanned ones; the rest barely affect the order)
UPDATE products p SET off_scans = GREATEST(1, round(p.off_scans::numeric / v.n))::int
FROM (SELECT n, unnest(string_to_array(codes, ' ')) AS code FROM (VALUES
  (3, '20471613 20475598 20936600 3046920010603 3270160339945 3800082900567 5000358218312 5000127062092 5000127163096 5000137121994 5000157076397 8718114724430 5010003064744 5010029000016 5010029000504 5010044000404 5010044000701 5011273040698 5014213711290 5014213711306 5019503018974 50184385 50184453 5021991938856 5034467000223 50457243 5052004706292 5056051802419 5060042641406 5060088705179 7622210445346 3800207820299 8002210560000 8410076900302 8718114724485 5052909732600 5034467000216 9350271000164 5060482840179 3415581101928 8000430138931 4013159604551 3046920021043 5025125000129 5025125000006 5201054017432 5201054017418 8005110004674 35592394 8000500435557 8000500416938 4335619110335 8000500435618 5010029231212 4335619082977 8000500455043'),
  (4, '0612322000127 0680569854124 4056489017479 3019081238643 3068320084602 3073780918763 3073781091861 3502110009357 5000157076410 5000159559485 5000168036755 5000168198491 5013803991982 5035139217604 5060042641413 5060042641420 5060042641437 5201219046154 5411188114536 5412514350000 6191509905058 7610100034084 7611100054713 8000500009673 8001060000933 8001060375109 8002210112445 8006380226001 8410076600837 9322969000015 3273220182574 5900512850290 7622210578464 7622210584724 8005110000775 8801073211667 4056489695318 4000417670915 4335619016217 5060088700822 5900531001512 8000500455135 4005808890576'),
  (5, '10051108 20005771 20006105 20443375 20534479 20994945 3068320080000 3155250349793 3178530407396 3256540000698 3421557910203 4000417702005 5000111041843 5000157062673 5010029000801 5038862136174 5060092030977 5411188118121 5900531000010 6111035000430 6191509900671 6921804700269 7394376616228 8000430132267 8001250120076 8005110551215 8712566134144 8715035130302 16256866 5391532121710 4056489009412 5449000267412 5411188124702 8005110517006 5060337220415 4056489126669 8711327370708 8005110001673 4056489223351 0815074022915 4056489416951 8410076901033 4056489687641 5060088700082 5060088700099 5060088700136 7622202019265 4056489855040 8000500425183 7394376621932 80798026 5059319036373 8721274812831 3337875597210'),
  (6, '8410076600790 0898999000503 20026370 20177218 20201838 20416690 3017760363396 3168930009078 3228020232028 5000426171518 5010029000061 5060042641000 5711953068881 8000430135268 8000500227848 8001250120342 8001250120410 8008698007303 8076809521581 8076809523509 8410076801203 8410076601445 8715035110304 8801043150620 8801073110502 20103286 8008343201179 4056489135623 8000500310397 4056489105169 4056489336136 3329770077003 4056489470847 8000500359556 4056489530091 4056489759096 5060088700112 5060088700105 16256163 80785385 8000500447895 3337875784054'),
  (7, '20177201 3178530402995 5010029221091 5053990107339 5053990161966 6111035000058 8000430133035 8000430138719 8001250120120 8008343200660 8076809572897 8076809573252 8422174010029 8712429350100 8715035210301 90162800 5060088706534 5411188130031 5410126006360 4056489617181 8410076901026 4056489774747 4056489723233 4056489834267 10614594 42182634'),
  (8, '0078895126396 75041670 20019907 20067274 20815394 3046920010047 3068320014067 5010477348630 5053827101424 5053990167807 5053990167845 5060108450348 5201004021328 5411188118961 5411188121213 5449000011527 8004030026018 8008698011065 8410076801197 5411188127697 4056489104230 4056489440116 0011210697003 4056489182528 5410126006353 4056489238072 4056489412175 4056489215226 4056489471264 8402001010873 4056489723240 4335619201859'),
  (9, '20004132 20005832 4008400183022 5000184321064 8000320010095 8005110630408 8008698005576 8008698007389 80042532 8715035130104 8715700407760 8853662056012 5202390020407 4056489232872 4056489163534 5010029229110 4335619014404 4335619014459'),
  (10, '0898999000022 5000157024671 87157215 5060245605397 5410126726947 5411188543381 8853662056661 4056489028109 8410076801180 4056489346364 4056489664567 8801073116467 4335619014442'),
  (11, '3159470000120 3229820787015 4014400901191 40893532 8715035150300 5010029201246 5411188119098 5449000004840 5449000028921 8000500037560 7614500010013 8076809523738 8076809529419 8715035110809 5411188119753 4056489406662 5053990161669 4056489721413'),
  (12, '20047238 20267605 20724696 3017620425035 3045140105502 3046920028004 3046920028363 3046920028721 3046920029674 3046920029759 3168930010265 3274080005003 40084725 87157239 5053990127726 5410126716016 5411188110835 5411188110842 5411188112709 5411188115366 5411188116592 5449000000439 5449000054227 5449000131805 5449000131836 5449000214799 54491069 6410500090014 7300400118101 7613035833272 7622210449283 80052760 80177173 80176800 8076802085981 8076809513753 80761761 8410076481597 8715035110106 90162602 5411188124689 5411188128311 20995553 5411188130055 4056489258346 4056489366461 4056489406679 8076809579100 4056489467953 4056489682677 4056489685937 4056489724070 4056489920045 5900951311505 5900951313592 13356194 8000500426494 8076800376999')
) x(n, codes)) v
WHERE p.barcode = v.code AND p.source = 'off';

-- ── 3. Aisles ──────────────────────────────────────────────────────────────
-- What the product *is* (usually the last words of the name) beats what's in it: "Chicken &
-- Vegetable Soup" is a soup, "Burger Buns" are bread.
CREATE TEMP TABLE moved AS
SELECT id, category AS old, CASE
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Sauces & Condiments','Fruit & Veg','Dairy & Eggs','Tins & Jars','Cheese','Other','Pasta, Rice & Grains','Snacks & Crisps','Bakery')
       AND n ~* '\m(soups?|broth|chowder|gazpacho)\M' AND n !~* '\m(stock|cubes?|mix|croutons|bone broth|noodles?|spoons?|vegetables)\M' THEN 'Ready Meals'
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Fruit & Veg','Other','Ready Meals')
       AND n ~* '\m(stock (cubes?|pots?|powder)|stock$|bouillon|gravy( granules)?|seasoning( mix)?|bovril|marinade|rub|recipe mix|coating mix)\M'
       AND n !~* '\m(in|with|and|pies?)\M' THEN 'Sauces & Condiments'
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Fruit & Veg','Other') AND n ~* '\m(pot noodle|ramen|instant noodles|noodle soup|super noodles)\M' THEN 'Pasta, Rice & Grains'
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Fruit & Veg','Other','Cheese','Dairy & Eggs')
       AND (n ~* '\m(falafels?|vegan|veggie|vegetarian|meat[- ]?free|meatless|plant[- ]based|tofu|tofoo|tempeh|seitan|isn.?t|no[- ](chicken|beef|pork)|vegetable fingers|soya? mince)\M'
            OR b ~* '^(linda mccartney|quorn|cauldron|gosh|this$|beyond meat|the tofoo|vivera|richmond meat|plant kitchen|plant menu|moving mountains|meatless farm|squeaky bean|violife|the vegetarian butcher)') THEN 'Plant-based'
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Cheese','Other','Fruit & Veg','Dairy & Eggs') AND n ~* '\m(buns?|baps?|rolls|bread|breadsticks|loaf|bloomer|farmhouse|ciabatta|sourdough|flatbreads?|piadina|brioche|bagels?|wraps?)$'
       AND n !~* '\m(sausage|meat|bacon|spring|egg|swiss|salmon|chicken|beef|pork|turkey|lamb|duck|cinnamon|haddock)\M.*\m(rolls|loaf|wraps?|bagels?)$|\mmeat ?loaf\M|\m(on|with)\M' THEN 'Bakery'
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Fruit & Veg','Cheese','Other','Pasta, Rice & Grains') AND n ~* '\m(sauces?|ketchup|mayo(nnaise)?|relish|chutney|pesto|dressing|dip|hummus|houmous|vinegar)$'
       AND n !~* '\m(in|with|on|spaghetti|burgers?|love corn)\M' THEN 'Sauces & Condiments'
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Cheese','Fruit & Veg','Dairy & Eggs','Other') AND n ~* '\m(crisps|tortilla chips|puffs|popcorn|crackers|rice cakes|pork scratchings|jerky|biltong|prawn crackers)$' THEN 'Snacks & Crisps'
  WHEN category IN ('Meat & Poultry','Fish & Seafood','Fruit & Veg','Cheese','Dairy & Eggs','Other','Sauces & Condiments')
       AND n ~* '\m(pizzas?|margherita|lasagne|moussaka|sandwich(es)?|sushi|risotto|biryani|curry|tikka masala|korma|chow mein|stir[- ]fry|cottage pie|shepherd''?s pie|fish pie|steak pie|pie|pies|quiche|pasty|pasties|samosas?|bhajis?|pakoras?|spring rolls?|gyozas?|dumplings|kievs?|casserole|stew|hotpot|burrito|enchiladas|cannelloni|macaroni cheese|mac (and|&|n) cheese|spaghetti bolognese|fish cakes|ready meal|meal for (one|two|1|2))$'
       AND n !~* '\m(sauce|paste|kit|spice|mix|seasoning|powder|apple pie|cherry pie|mince pies?|custard pie|pecan pie|banoffee pie|lemon meringue pie|pumpkin pie|key lime pie)\M' THEN 'Ready Meals'
  WHEN category IN ('Sauces & Condiments','Other') AND btrim(regexp_replace(n, '\m(tesco|sainsbury''?s|asda|aldi|lidl|morrisons|waitrose|m&s|co-?op|organic|fresh|british|large|small|mixed|loose|baby|bunch(ed)?|cut|living|growing|sliced|chopped|washed|flat|leaf|curly|red|green|sweet|long|pointed|\d+)\M', '', 'gi'))
       ~* '^(spring|salad)? ?(onions?|parsley|coriander|basil|mint|thyme|rosemary|chives|dill|chill?ies|peppers?|ginger|garlic|leeks?|shallots?|celery|lettuce|rocket|spinach|cucumbers?|tomatoes|mushrooms?|cabbage|carrots?|beansprouts|peach(es)?|nectarines?|plums?|apples?|pears?|lemons?|limes?|melon|kiwis?|avocados?)$'
       AND n !~* '\m(dried|ground|sauce|paste|pickled|frozen|granules|powder|tin|jar)\M' THEN 'Fruit & Veg'
  WHEN category = 'Fruit & Veg' AND n ~* '\m(soreen|biscotti|brite|malt loaf|loaf cake)\M' THEN 'Biscuits & Cakes'
  WHEN category = 'Snacks & Crisps' AND n ~* '(\d+ ?% ?(cocoa|cacao)|(cocoa|cacao).*\d+ ?%|\m(dark|milk|white) chocolate$)' AND n !~* '\m(nuts?|almonds?|raisins|peanuts|bar|rice cakes?)\M' THEN 'Chocolate & Sweets'
  WHEN category IN ('Snacks & Crisps','Other') AND b ~* '^(lindt|green & black|tony''?s choco|cadbury|galaxy|kinder|milka|montezuma|divine|moser roth|ritter sport)' AND n !~* '\m(biscuits?|drinking|cocoa powder|hot|cake|spread|bourn ?vita|ice|brunch)\M' THEN 'Chocolate & Sweets'
  WHEN category = 'Other' AND n ~* '\m(buttery|spreadable|proactiv|olivio|elmlea|sour cream|cr[èe]me fra[iî]che|rice pudding|custard)\M' OR category = 'Other' AND b ~* '^(flora|benecol|bertolli|lurpak|elmlea|clover|stork)' THEN 'Dairy & Eggs'
  WHEN category = 'Other' AND (n ~* '\m(corona|heineken|budweiser|guinness|spirits?|martini|aperitif|sangria|cocktail)\M' AND n !~* '\m(prawn|fruit|sauce|sausages?|mocktail|0\.0)\M') THEN 'Alcohol'
  WHEN category = 'Other' AND (n ~* '\m(matcha|infusion|squash|caf[ée] au lait|cappuccino|electrolytes?|protein (shake|drink|water)|bourn ?vita|drinking|smoothie|spring water|instant coffee|coffee|pods|capsules|teas?)\M' OR b ~* '^(evian|volvic|buxton|highland spring|clipper|twinings|pukka|teapigs|nescaf|lavazza|taylors|san pellegrino|fever|bellarom|kenco|monster|red bull|rockstar)') THEN 'Drinks'
  WHEN category = 'Other' AND n ~* '\m(christmas pudding|sponge( pudding)?|puddings?|cheesecakes?|pastry|pastries|gateau|eclairs?|profiteroles|crumble|meringues?|trifle|panettone|stollen|roulade|torte|strudel|macarons|tiffin|rocky road|soreen)\M' AND n !~* '\m(yorkshire|black|puff|filo|shortcrust|white|mix|rice)\M' THEN 'Biscuits & Cakes'
  WHEN category = 'Other' AND n ~* '\m(yorkshire puddings?|puff pastry|filo|shortcrust|poppadoms?|croutons|breadcrumbs|crackerbread|crisp ?bread|krisprolls|pancakes?)\M' AND n !~* '\mmix\M' THEN 'Bakery'
  WHEN category = 'Other' AND n ~* '\m(peas|green beans|runner beans|sweetcorn|corn (on the )?cobs?|cobettes|parsnips?|swede|radish(es)?|asparagus|kale|chard|pak choi|salad|slaw|berries|fruit salad|stir ?fry (mix|veg\w*)|greens|squash|aubergines?|mange ?tout|sugar ?snap)\M' AND n !~* '\m(powder|super|mix(ed)? grains|crisps?|snaps?|juice|canned|tin|soup)\M' THEN 'Fruit & Veg'
  WHEN category = 'Other' AND n ~* '\m(pancetta|pigs (in|under)|gammon|chipolatas?|steaks?|joint|ribs|wings|goujons|nuggets|meat|venison|salami|serrano|brisket)\M' THEN 'Meat & Poultry'
  WHEN category = 'Other' AND n ~* '\m(fillets|fishcakes?|scallops|crayfish|oysters?|octopus|sea ?bass|plaice|sole|lobster|caviar|roe)\M' AND n !~* '\m(mini fillets|mushroom|sauce)\M' THEN 'Fish & Seafood'
  WHEN category = 'Other' AND n ~* '\m(grains|cous ?cous|lentils?|chickpeas|giant cous|pulses|ramen|flax ?seeds?|chia|barley|semolina|cornflour|yeast|sprinkles|icing( sugar)?|caster sugar|granulated( sugar)?|demerara|brown sugar|cane sugar|baking (powder|soda)|bicarbonate|cake mix|pancake mix|bread mix|marzipan|fondant)\M' AND n !~* '\mextract\M' THEN 'Pasta, Rice & Grains'
  WHEN category = 'Other' AND n ~* '\m((sea |rock |himalayan |table )salt$|salt$|pepper$|(bbq|sweet chilli|teriyaki) (sauce|glaze)|sriracha|paprika|cinnamon$|ground cinnamon|cumin|turmeric|oregano|spice( mix)?|vanilla (extract|essence|paste)|fajita (mix|kit)|taco (mix|kit)|(fajita|taco|burrito|enchilada) (kit|mix)|tahini|creamed coconut|coconut (cream|milk)|tomato pur[eé]e|yeast extract|vegemite)\M' AND n !~* '\m(crisps?|nuts|chips|almonds|caramel|popcorn|bites)\M' THEN 'Sauces & Condiments'
  WHEN category = 'Other' AND n ~* '\m(maple|golden syrup|honeycomb honey|peanut|almond) ?(syrup|butter)?$' AND n ~* '\m(syrup|butter)\M' THEN 'Spreads & Preserves'
  WHEN category = 'Other' AND n ~* '\m(nuts?|nut mix|walnuts?|hazelnuts|macadamias?|protein (bar|balls|crisps)|bombay|corn snacks|crunchies|pistachios?|sunflower seeds|pumpkin seeds)\M' AND n !~* '\m(milk|drink|bread|cake|butter)\M' THEN 'Snacks & Crisps'
  WHEN category = 'Other' AND n ~* '\m(fizzy|gum|bonbons?|rock|humbugs?|snickers|mars|bounty|easter egg|selection box|advent|nougat|turkish delight|candy canes?)\M' AND n !~* '\m(cream|sourdough|drink|water|salt)\M' THEN 'Chocolate & Sweets'
END AS new
FROM (SELECT id, category, name AS n, COALESCE(brand, '') AS b FROM products WHERE is_uk AND source = 'off') p;
DELETE FROM moved WHERE new IS NULL OR new = old;

-- What's left in "Other": let similar products decide. Words that point to one aisle at least 80%
-- of the time get a vote, and so do (non-supermarket) brands that sell mostly one kind of thing.
CREATE TEMP TABLE words AS
SELECT p.id, p.category, w.w, w.pos
FROM products p, LATERAL (SELECT w, max(pos) AS pos FROM regexp_split_to_table(lower(p.name), '[^a-zà-ÿ]+') WITH ORDINALITY x(w, pos)
                          WHERE length(w) >= 3 AND w NOT IN ('protein','vitamin','flavour','organic','the','and','with') GROUP BY w) w
WHERE p.is_uk AND NOT EXISTS (SELECT 1 FROM moved m WHERE m.id = p.id);
CREATE TEMP TABLE clues AS
SELECT w, category, n::numeric / tot AS purity FROM (
  SELECT w, category, count(*) n, sum(count(*)) OVER (PARTITION BY w) tot FROM words WHERE category <> 'Other' GROUP BY 1, 2) c
WHERE tot >= 10 AND n >= 0.8 * tot;
INSERT INTO moved (id, old, new)
SELECT DISTINCT ON (w.id) w.id, 'Other', c.category
FROM words w JOIN clues c USING (w) WHERE w.category = 'Other'
GROUP BY w.id, c.category ORDER BY w.id, sum(c.purity) DESC, max(w.pos) DESC;
INSERT INTO moved (id, old, new)
SELECT p.id, 'Other', b.category FROM products p JOIN (
  SELECT lower(brand) AS brand, category FROM (
    SELECT brand, category, count(*) n, sum(count(*)) OVER (PARTITION BY lower(brand)) tot
    FROM products WHERE is_uk AND category <> 'Other' AND brand IS NOT NULL AND supermarket IS NULL
      AND brand !~* '(tesco|sainsbury|asda|aldi|lidl|morrisons|waitrose|m ?& ?s|marks|co-?op|iceland|ocado)'
    GROUP BY 1, 2) z WHERE tot >= 6 AND n >= 0.75 * tot) b ON lower(p.brand) = b.brand
WHERE p.is_uk AND p.category = 'Other' AND p.source = 'off' AND NOT EXISTS (SELECT 1 FROM moved m WHERE m.id = p.id);

UPDATE products p SET category_before_015 = p.category, category = m.new
FROM moved m WHERE m.id = p.id AND p.category IS DISTINCT FROM m.new;

-- ── 4. Names ───────────────────────────────────────────────────────────────
UPDATE products SET name = replace(replace(replace(replace(regexp_replace(name, '&(amp;)+', '&', 'g'), '&quot;', '"'), '&#39;', ''''), '&gt;', '>'), '&lt;', '<')
WHERE source = 'off' AND name ~ '&(amp|quot|#39|gt|lt);';
UPDATE products SET name = regexp_replace(regexp_replace(initcap(lower(name)), '([''’])S\M', '\1s', 'g'), '\m(And|Of|With|In|The|For)\M(?!$)', lower('\1'), 'g')
WHERE source = 'off' AND name = upper(name) AND name ~ '[A-Z]{4}';
UPDATE products SET name = upper(left(name, 1)) || substr(name, 2)
WHERE source = 'off' AND name ~ '^[a-zà-ÿ]' AND name !~ '^[a-z][A-Z]';
UPDATE products SET brand = regexp_replace(initcap(lower(brand)), '([''’])S\M', '\1s', 'g')
WHERE source = 'off' AND brand = upper(brand) AND brand ~ '[A-Z]{5}';

DROP TABLE moved, words, clues;
