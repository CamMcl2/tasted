import Fastify        from 'fastify';
import cors           from '@fastify/cors';
import { createClient } from '@supabase/supabase-js';

const PORT = Number(process.env.PORT) || 3001;
const fastify = Fastify({ logger: true });

// Only the frontend(s) listed in FRONTEND_URL (comma-separated) may call the API.
// Localhost is always allowed so `npm run dev` works.
const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);

// An entry may contain * as a wildcard, e.g. https://tasted-*.vercel.app for preview deploys.
function originMatches(pattern, origin) {
  if (!pattern.includes('*')) return pattern === origin;
  const re = new RegExp('^' + pattern.split('*').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[a-z0-9-]+') + '$', 'i');
  return re.test(origin);
}

await fastify.register(cors, {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // curl, health checks
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
    if (allowedOrigins.length === 0 || allowedOrigins.some(a => originMatches(a, origin))) return cb(null, true);
    cb(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  credentials: true,
});

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY — see api/.env.example');
  process.exit(1);
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// Strip characters that break PostgREST's or()/ilike filter syntax.
const cleanSearch = (q) => String(q || '').replace(/[,()*%\\:"]/g, ' ').replace(/\s+/g, ' ').trim();

const FREE_SCAN_LIMIT = 10;

// Taste-profile sliders: keep only known-shaped keys with integer values -2..2.
function cleanAttributes(a) {
  const out = {};
  if (a && typeof a === 'object') {
    for (const [k, v] of Object.entries(a)) {
      if (/^[a-z_]{1,24}$/.test(k) && Number.isInteger(v) && v >= -2 && v <= 2) out[k] = v;
    }
  }
  return out;
}

// ── Health ────────────────────────────────────────────────────────────────────
fastify.get('/',       async () => ({ status: 'ok' }));
fastify.get('/health', async () => ({ status: 'ok', ts: new Date().toISOString() }));

// ── Barcode lookup: Supabase → Open Food Facts ────────────────────────────────
fastify.get('/product/:barcode', async (req, reply) => {
  const { barcode } = req.params;

  // 1. Check our database first
  const { data } = await supabase
    .from('products')
    .select('*')
    .eq('barcode', barcode)
    .single();

  if (data) return data;

  // 2. Fall back to Open Food Facts
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res  = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Tasted/1.0' },
    });
    clearTimeout(timer);

    const json = await res.json();
    if (json.status === 1 && json.product) {
      const p = json.product;
      const row = {
        barcode,
        name:      p.product_name || p.abbreviated_product_name || 'Unknown',
        brand:     (p.brands || '').split(',')[0].trim() || null,
        category:  p.categories_tags?.[0]?.replace('en:', '') || null, // DB trigger maps this to a Tasted category
        image_url: p.image_front_url || p.image_url || null,
      };
      // Save to DB so next scan is instant
      const { data: saved } = await supabase
        .from('products').insert(row).select().single();
      return saved || row;
    }
  } catch { /* OFF timeout or error */ }

  return reply.code(404).send({ error: 'not found', barcode });
});

// ── Search ────────────────────────────────────────────────────────────────────
fastify.get('/search', async (req) => {
  const { supermarket = '', category = '' } = req.query;
  const q = cleanSearch(req.query.q);
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);
  const { data, error } = await supabase.rpc('search_products', {
    q, p_store: supermarket, p_category: category, p_limit: limit,
  });
  if (error) fastify.log.error(error, 'search failed');
  return { results: data || [] };
});

// ── Trending ──────────────────────────────────────────────────────────────────
fastify.get('/trending', async () => {
  const { data } = await supabase
    .from('products')
    .select('id,barcode,name,brand,category,image_url,supermarket,avg_taste,avg_value,avg_quality,review_count,weekly_review_count')
    .eq('is_trending', true)
    .order('weekly_review_count', { ascending: false })
    .limit(12);

  // Fallback: no trending yet → return newest products
  if (!data || data.length === 0) {
    const { data: fallback } = await supabase
      .from('products')
      .select('id,barcode,name,brand,category,image_url,supermarket,avg_taste,avg_value,avg_quality,review_count')
      .order('created_at', { ascending: false })
      .limit(12);
    return { results: fallback || [] };
  }
  return { results: data };
});

// ── Post a review ─────────────────────────────────────────────────────────────
fastify.post('/review', async (req, reply) => {
  const { productId, userId, tasteRating, valueRating, qualityRating, text, isAnonymous,
          attributes, wouldBuyAgain, store, pricePaid, tags } = req.body || {};
  if (!productId || !tasteRating || !valueRating || !qualityRating) {
    return reply.code(400).send({ error: 'Missing required fields' });
  }
  const { error } = await supabase.from('reviews').insert({
    product_id:     productId,
    user_id:        isAnonymous ? null : (userId || null),
    taste_rating:   tasteRating,
    value_rating:   valueRating,
    quality_rating: qualityRating,
    text:           text || '',
    is_anonymous:   isAnonymous || false,
    attributes:     cleanAttributes(attributes),
    would_buy_again: typeof wouldBuyAgain === 'boolean' ? wouldBuyAgain : null,
    store:          typeof store === 'string' && store.trim() ? store.trim().slice(0, 40) : null,
    price_paid:     Number.isFinite(Number(pricePaid)) && pricePaid !== null && pricePaid !== '' ? Math.max(0, Number(pricePaid)) : null,
    tags:           Array.isArray(tags) ? tags.filter(t => typeof t === 'string').slice(0, 10).map(t => t.slice(0, 40)) : [],
  });
  if (error) {
    fastify.log.error(error, 'review insert failed');
    return reply.code(500).send({ error: error.message });
  }
  return { ok: true };
});

// ── Scan limit check ──────────────────────────────────────────────────────────
fastify.get('/scan-limit/:userId', async (req) => {
  const { userId } = req.params;
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from('scan_logs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('scanned_at', weekAgo);
  const used = count || 0;
  return { used, limit: FREE_SCAN_LIMIT, remaining: Math.max(0, FREE_SCAN_LIMIT - used) };
});

// ── Log a scan ────────────────────────────────────────────────────────────────
fastify.post('/scan-log', async (req) => {
  const { userId, productId, barcode } = req.body || {};
  if (userId) {
    // Best-effort: Supabase returns { error } rather than throwing, and its
    // query builder has no .catch(), which used to crash this route.
    const { error } = await supabase.from('scan_logs').insert({
      user_id:    userId,
      product_id: productId || null,
      barcode:    barcode   || null,
    });
    if (error) fastify.log.warn(error, 'scan log insert failed');
  }
  return { ok: true };
});

await fastify.listen({ port: PORT, host: '0.0.0.0' });
console.log(`✓ API on port ${PORT}`);
