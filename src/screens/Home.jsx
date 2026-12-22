import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES } from '../catalog.js';
import { CategoryIcon } from '../CategoryIcon.jsx';
import { supabase, run } from '../lib/supabase.js';
import { PRODUCT_COLS } from '../lib/products.js';
import { initialsOf } from '../lib/format.js';
import { useAuth, useNav } from '../contexts.js';
import { Avatar, Empty, ODBL_URL, OFF_SITE, ProductCard, ProductTile, SkeletonProductCard, extLink } from '../ui.jsx';

export default function HomeScreen({ reviewsVersion }) {
  const { user } = useAuth();
  const nav = useNav();
  const [popular, setPopular] = useState([]);
  const [trending, setTrending] = useState([]);
  const [friends, setFriends] = useState([]);
  const [state, setState] = useState('loading');     // loading | ready | failed
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef(null);

  const load = useCallback(async () => {
    const [pop, trend] = await Promise.allSettled([
      run(supabase.rpc('popular_products', { p_limit: 24 }).select(PRODUCT_COLS)),
      run(supabase.rpc('trending_products', { p_limit: 10 }).select(PRODUCT_COLS)),
    ]);
    if (pop.status === 'fulfilled') setPopular(pop.value);
    if (trend.status === 'fulfilled') setTrending(trend.value);
    setState(pop.status === 'fulfilled' ? 'ready' : 'failed');
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load, reviewsVersion]);

  // What people you follow have rated lately
  useEffect(() => {
    if (!user) { setFriends([]); return; }
    let live = true;
    (async () => {
      const ids = (await run(supabase.from('follows').select('following_id').eq('follower_id', user.id))).map(f => f.following_id);
      const rows = ids.length ? await run(supabase.from('reviews')
        .select(`id,taste_rating,value_rating,quality_rating,user_id,users(display_name),product:products(${PRODUCT_COLS})`)
        .in('user_id', ids).order('created_at', { ascending: false }).limit(10)) : [];
      if (live) setFriends(rows.filter(r => r.product));
    })().catch(() => {});
    return () => { live = false; };
  }, [user, reviewsVersion]);

  const firstName = (user?.display_name || '').split(' ')[0];

  return (
    <div className="screen"
      onTouchStart={e => { startY.current = e.currentTarget.scrollTop <= 0 ? e.touches[0].clientY : null; }}
      onTouchEnd={e => {
        if (startY.current != null && e.currentTarget.scrollTop <= 0 && e.changedTouches[0].clientY - startY.current > 80 && !refreshing) {
          setRefreshing(true); load();
        }
      }}>
      <div className="screen-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5 }}>Tasted</h1>
          <p className="muted" style={{ fontSize: 13 }}>{firstName ? `Hi ${firstName}, what are you trying today?` : 'Know what’s worth buying before you buy it.'}</p>
        </div>
        {user
          ? <button onClick={() => nav.openProfile(user.id)} aria-label="Your profile"><Avatar initials={initialsOf(user.display_name)} size={38}/></button>
          : <button className="btn btn-secondary btn-sm" onClick={() => nav.open({ type: 'auth' })}>Sign in</button>}
      </div>

      {refreshing && <div className="muted" style={{ textAlign: 'center', padding: 12, fontSize: 13 }}>Refreshing…</div>}

      <button className="receipt-cta" onClick={() => nav.open({ type: 'receipt' })}>
        <svg width="40" height="40" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="31" fill="#fff"/>
          <path d="M20 12h24v40l-4-3-4 3-4-3-4 3-4-3-4 3z" fill="#fff" stroke="#3a3226" strokeWidth="2.6" strokeLinejoin="round"/>
          <path d="M25 22h14M25 29h14M25 36h9" stroke="#3a3226" strokeWidth="2.6" strokeLinecap="round"/>
        </svg>
        <span style={{ flex: 1, textAlign: 'left' }}>
          <b>Just been shopping?</b><br/>
          <span style={{ fontSize: 13 }}>Scan your receipt and rate what you bought</span>
        </span>
        <span style={{ fontSize: 20 }} aria-hidden="true">›</span>
      </button>

      {/* Only once a few products have reviews */}
      {trending.length >= 3 && <>
        <div className="section-head" style={{ marginTop: 8 }}><h2 className="section-title">Trending on Tasted</h2></div>
        <div className="h-scroll">{trending.map(p => <ProductTile key={p.id} product={p} onClick={nav.openProduct}/>)}</div>
      </>}

      {friends.length > 0 && <>
        <div className="section-head" style={{ marginTop: 8 }}><h2 className="section-title">From people you follow</h2></div>
        <div className="h-scroll">
          {friends.map(r => (
            <div key={r.id} style={{ flexShrink: 0 }}>
              <ProductTile product={r.product} onClick={nav.openProduct}/>
              <button className="muted ellipsis" style={{ fontSize: 12, padding: '6px 4px', maxWidth: 148 }} onClick={() => nav.openProfile(r.user_id)}>{r.users?.display_name} rated this</button>
            </div>
          ))}
        </div>
      </>}

      <div className="section-head" style={{ marginTop: 8 }}><h2 className="section-title">Browse aisles</h2></div>
      <div className="aisle-grid">
        {CATEGORIES.filter(c => c.name !== 'Other').slice(0, 12).map(c => (
          <button key={c.name} className="aisle" onClick={() => nav.goTab('search', { category: c.name })}>
            <CategoryIcon category={c.name} size={44}/><span>{c.name}</span>
          </button>
        ))}
      </div>
      <div style={{ padding: '0 16px 4px' }}>
        <button className="link-btn" onClick={() => nav.goTab('search', { category: '' })}>See all aisles and products →</button>
      </div>

      <div className="section-head" style={{ marginTop: 12 }}><h2 className="section-title">Popular in the UK</h2></div>
      {state === 'loading' ? [1, 2, 3].map(i => <SkeletonProductCard key={i}/>)
        : popular.length ? popular.map(p => <ProductCard key={p.id} product={p} onClick={nav.openProduct}/>)
          : state === 'failed' ? (
            <Empty title="Couldn’t load products">
              Check your connection and try again.<br/>
              <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => { setState('loading'); load(); }}>Try again</button>
            </Empty>
          ) : <Empty title="Nothing here yet">Scan something from your cupboard and be the first to review it.</Empty>}

      <p className="muted" style={{ fontSize: 11, textAlign: 'center', padding: '20px 12px 4px', lineHeight: 1.5 }}>
        Product data from <a style={{ color: 'inherit', textDecoration: 'underline' }} href={OFF_SITE} {...extLink}>Open Food Facts</a>,
        {' '}available under the <a style={{ color: 'inherit', textDecoration: 'underline' }} href={ODBL_URL} {...extLink}>Open Database License</a>.
      </p>
    </div>
  );
}
