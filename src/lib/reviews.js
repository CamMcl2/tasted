import { supabase, run } from './supabase.js';
import { PRODUCT_COLS } from './products.js';

// Your own review of a product, anonymous or not, or null.
export async function myReview(productId) {
  const row = await run(supabase.from('review_authors').select('review:reviews(*)').eq('product_id', productId).maybeSingle());
  return row?.review || null;
}

export const productReviews = productId => run(supabase.from('reviews').select('*,users(display_name)')
  .eq('product_id', productId).order('created_at', { ascending: false }).limit(200));

// Newest first. Your own list includes the ones you posted anonymously.
export async function reviewsBy(userId, mine) {
  const cols = `*,product:products(${PRODUCT_COLS})`;
  const rows = mine
    ? (await run(supabase.from('review_authors').select(`review:reviews(${cols})`).order('created_at', { ascending: false }).limit(200))).map(r => r.review)
    : await run(supabase.from('reviews').select(cols).eq('user_id', userId).order('created_at', { ascending: false }).limit(200));
  return rows.filter(r => r?.product);
}
