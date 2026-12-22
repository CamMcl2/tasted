// Finds a product by barcode: Tasted's own catalogue first, then Open Food Facts. Anything found
// there is saved, so the next scan is instant. Replaces the Railway API.
// People can scan before signing in, so there's no user to check. Deploy with verify_jwt off (the
// app's publishable key isn't a JWT); the function checks that key itself. It only ever writes what
// Open Food Facts returns for a valid barcode.
import { createClient } from 'npm:@supabase/supabase-js@2';

const secretKeys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  secretKeys.default ?? Object.values(secretKeys)[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const publishableKeys = Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}'));

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// EAN-8, UPC-A, EAN-13 and ITF-14 all end in the same kind of check digit.
function validBarcode(code: string) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// Open Food Facts category tags -> Tasted aisle, most specific first. Same table as the bulk import.
const AISLES: [string, string[]][] = [
  ['Alcohol', ['alcoholic-beverages']],
  ['Plant-based', ['plant-based-milk-alternatives', 'meat-analogues', 'dairy-substitutes', 'tofu']],
  ['Frozen', ['ice-creams-and-sorbets', 'frozen-desserts', 'frozen-foods']],
  ['Cheese', ['cheeses']],
  ['Chocolate & Sweets', ['chocolates', 'confectioneries', 'candies']],
  ['Biscuits & Cakes', ['biscuits-and-cakes', 'biscuits', 'cakes', 'pastries']],
  ['Breakfast & Cereal', ['breakfast-cereals', 'porridges', 'mueslis']],
  ['Ready Meals', ['meals', 'pizzas', 'soups', 'sandwiches', 'pies', 'quiches']],
  ['Snacks & Crisps', ['crisps', 'chips-and-fries', 'salty-snacks', 'nuts', 'cereal-bars', 'popcorn', 'crackers', 'bars']],
  ['Bakery', ['breads', 'viennoiseries', 'wraps', 'flatbreads']],
  ['Meat & Poultry', ['meats', 'poultries', 'sausages', 'hams', 'prepared-meats']],
  ['Fish & Seafood', ['fishes', 'seafood']],
  ['Dairy & Eggs', ['dairies', 'milks', 'yogurts', 'eggs', 'butters', 'creams']],
  ['Sauces & Condiments', ['sauces', 'condiments', 'spices', 'dips', 'vegetable-oils', 'broths', 'vinegars']],
  ['Spreads & Preserves', ['spreads', 'jams', 'honeys', 'sweet-spreads', 'nut-butters', 'syrups']],
  ['Pasta, Rice & Grains', ['pastas', 'rices', 'cereal-grains', 'noodles', 'flours', 'seeds']],
  ['Tins & Jars', ['canned-foods', 'baked-beans']],
  ['Drinks', ['beverages', 'waters', 'fruit-juices', 'teas', 'coffees', 'sodas']],
  ['Fruit & Veg', ['fresh-fruits', 'fresh-vegetables', 'fruits', 'vegetables', 'salads']],
];
const aisle = (tags: string[] = []) =>
  AISLES.find(([, keys]) => keys.some((k) => tags.includes(`en:${k}`)))?.[0] ?? null;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405);
  if (!publishableKeys.includes(req.headers.get('apikey') ?? '')) return reply({ error: 'Not allowed' }, 401);
  const { code } = await req.json().catch(() => ({}));
  if (typeof code !== 'string' || !validBarcode(code)) return reply({ product: null, reason: 'invalid' });

  const { data: known, error } = await db.rpc('product_by_barcode', { p_code: code }).maybeSingle();
  if (error) { console.error('lookup failed', error.message); return reply({ error: 'Lookup failed' }, 500); }
  if (known) return reply({ product: known });

  let found;
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en,brands,categories_tags,image_front_url`,
      { headers: { 'User-Agent': 'Tasted/1.0' }, signal: AbortSignal.timeout(7000) },
    );
    if (res.status !== 404 && !res.ok) return reply({ product: null, reason: 'unavailable' });
    found = (await res.json())?.product;
  } catch {
    return reply({ product: null, reason: 'unavailable' });
  }
  const name = (found?.product_name_en || found?.product_name || '').trim().slice(0, 160);
  if (name.length < 2) return reply({ product: null, reason: 'unknown' });

  const row = {
    barcode: code, name, source: 'off',
    brand: found.brands?.split(',')[0].trim().slice(0, 80) || null,
    category: aisle(found.categories_tags),       // null lets the database work it out from the name
    image_url: found.image_front_url || null,
  };
  const { data: saved } = await db.from('products').insert(row).select().single();
  if (saved) return reply({ product: saved });
  // Two people scanned it at the same moment: the other one saved it.
  const { data: raced } = await db.rpc('product_by_barcode', { p_code: code }).maybeSingle();
  return reply({ product: raced ?? null, reason: raced ? undefined : 'unavailable' });
});
