-- Migration 006: also auto-categorise products inserted as 'Other'
-- (the barcode lookup used to default to 'Other' when Open Food Facts had no category tags)
CREATE OR REPLACE FUNCTION products_set_category()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
  IF NEW.category IS NULL OR NEW.category = 'Other' OR NEW.category NOT IN ('Spreads & Preserves', 'Sauces & Condiments', 'Drinks', 'Alcohol', 'Plant-based', 'Biscuits & Cakes', 'Breakfast & Cereal', 'Chocolate & Sweets', 'Cheese', 'Snacks & Crisps', 'Frozen', 'Dairy & Eggs', 'Meat & Poultry', 'Fish & Seafood', 'Ready Meals', 'Bakery', 'Pasta, Rice & Grains', 'Tins & Jars', 'Fruit & Veg', 'Other') THEN
    NEW.category_legacy := COALESCE(NEW.category_legacy, NEW.category);
    NEW.category := tasted_category(NEW.name, NEW.brand, NEW.category);
  END IF;
  NEW.name := btrim(regexp_replace(NEW.name, '\s+', ' ', 'g'));
  RETURN NEW;
END;
$fn$;

UPDATE products SET category = tasted_category(name, brand, category_legacy)
WHERE category = 'Other' AND tasted_category(name, brand, category_legacy) <> 'Other';
