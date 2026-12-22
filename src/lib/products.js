import { supabase, run } from './supabase.js';
import { coreProductName, widerTerms } from './compare.js';

export const PRODUCT_COLS = 'id,barcode,name,brand,category,image_url,supermarket,stores,score,avg_taste,avg_value,avg_quality,'
  + 'review_count,buy_again_pct,attribute_stats,top_tags,avg_price,is_fresh,source';

// Characters that mean something to SQL LIKE, or that never appear in a product name.
export const cleanSearch = q => (q || '').replace(/[,()*%_\\:"]/g, ' ').replace(/\s+/g, ' ').trim();

// Results are kept for the session, so going back to something already searched is instant.
export const PAGE = 30;
const cache = new Map();
export const clearSearchCache = () => cache.clear();

export async function searchProducts({ q = '', store = '', category = '', sort = '', page = 0 } = {}) {
  const key = JSON.stringify([q.toLowerCase(), store, category, sort, page]);
  if (cache.has(key)) return cache.get(key);
  const rows = await run(supabase.rpc('search_products', {
    q, p_store: store, p_category: category, p_sort: sort, p_limit: PAGE, p_offset: page * PAGE,
  }).select(PRODUCT_COLS));
  cache.set(key, rows);
  return rows;
}

// The same kind of thing from other brands and shops, widening the search until there's enough.
export async function findSimilar(product) {
  const found = new Map();
  for (const q of widerTerms(coreProductName(product))) {
    for (const p of await searchProducts({ q: cleanSearch(q), category: product.category || '' })) {
      if (p.id !== product.id && !found.has(p.id)) found.set(p.id, p);
    }
    if (found.size >= 6) break;
  }
  return [...found.values()];
}

// { product } when found, otherwise { reason }: invalid | unknown | unavailable
export async function lookupBarcode(code) {
  const known = await run(supabase.rpc('product_by_barcode', { p_code: code }).select(PRODUCT_COLS).maybeSingle(), 8000);
  if (known) return { product: known };
  const { data, error } = await supabase.functions.invoke('barcode-lookup', { body: { code } });
  if (error) return { reason: 'unavailable' };
  return data;
}

export const loadProduct = id => run(supabase.from('products').select(PRODUCT_COLS).eq('id', id).maybeSingle());
