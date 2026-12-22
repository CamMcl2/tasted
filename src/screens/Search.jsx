import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES, SUPERMARKETS } from '../catalog.js';
import { CategoryIcon } from '../CategoryIcon.jsx';
import { PAGE, cleanSearch, searchProducts } from '../lib/products.js';
import { useNav } from '../contexts.js';
import { ClockIco, Empty, ProductCard, SearchIco, SkeletonProductCard, Spinner } from '../ui.jsx';

const SORTS = [['', 'Best match'], ['rating', 'Top rated'], ['reviews', 'Most reviewed']];
const RECENT = 'tasted.searches';
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch { return []; } };

export default function SearchScreen({ params, reviewsVersion }) {
  const nav = useNav();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({ store: '', category: params.category || '', sort: '' });
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState('loading');     // loading | ready | failed
  const [loadingMore, setLoadingMore] = useState(false);
  const [recent, setRecent] = useState(readRecent);
  const [focused, setFocused] = useState(false);
  const request = useRef(0);                         // ignore answers to searches that are out of date
  const sentinel = useRef(null);
  const screen = useRef(null);

  // Tapping an aisle on the home screen starts a fresh browse.
  useEffect(() => {
    if (params.category === undefined) return;
    setQ(''); setFilters({ store: '', category: params.category, sort: '' });
  }, [params]);

  useEffect(() => {
    const id = ++request.current;
    setState('loading');
    const timer = setTimeout(async () => {
      try {
        const rows = await searchProducts({ q: cleanSearch(q), ...filters });
        if (id !== request.current) return;
        setResults(rows); setPage(0); setHasMore(rows.length === PAGE); setState('ready');
        screen.current?.scrollTo({ top: 0 });
      } catch {
        if (id === request.current) { setResults([]); setHasMore(false); setState('failed'); }
      }
    }, q ? 150 : 0);
    return () => clearTimeout(timer);
  }, [q, filters, reviewsVersion]);

  const loadMore = useCallback(async () => {
    if (state !== 'ready' || loadingMore || !hasMore) return;
    const id = request.current;
    setLoadingMore(true);
    try {
      const rows = await searchProducts({ q: cleanSearch(q), ...filters, page: page + 1 });
      if (id === request.current) {
        setResults(prev => { const seen = new Set(prev.map(p => p.id)); return [...prev, ...rows.filter(r => !seen.has(r.id))]; });
        setPage(page + 1); setHasMore(rows.length === PAGE);
      }
    } catch { if (id === request.current) setHasMore(false); } finally { setLoadingMore(false); }
  }, [state, loadingMore, hasMore, q, filters, page]);

  // Load the next page when the bottom of the list is nearly in view.
  useEffect(() => {
    const io = new IntersectionObserver(entries => { if (entries[0].isIntersecting) loadMore(); }, { root: screen.current, rootMargin: '600px' });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [loadMore]);

  function remember() {
    const term = q.trim();
    if (term.length < 3) return;
    const next = [term, ...recent.filter(r => r.toLowerCase() !== term.toLowerCase())].slice(0, 8);
    setRecent(next);
    try { localStorage.setItem(RECENT, JSON.stringify(next)); } catch { /* storage blocked */ }
  }
  const toggle = (key, value) => setFilters(f => ({ ...f, [key]: f[key] === value ? '' : value }));

  const { store, category, sort } = filters;
  const loading = state === 'loading';
  const heading = q.trim() ? `Results for “${q.trim()}”` : category || (store ? `Everything at ${store}` : 'All products');

  return (
    <div className="screen" ref={screen}>
      <div className="screen-head">
        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 12 }}>Search</h1>
        <form className="search-wrap" role="search" onSubmit={e => { e.preventDefault(); remember(); document.activeElement?.blur(); }}>
          <SearchIco/>
          <input type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" aria-label="Search products"
            placeholder="Product name or brand…" value={q} onChange={e => setQ(e.target.value)}
            onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); remember(); }}/>
          {q && <button type="button" className="search-clear" aria-label="Clear search" onClick={() => setQ('')}>×</button>}
        </form>
        {focused && !q && recent.length > 0 ? (
          // onPointerDown keeps the keyboard's blur from hiding the row before the tap lands
          <div className="chip-row" style={{ marginTop: 10 }} onPointerDown={e => e.preventDefault()}>
            {recent.map(r => <button key={r} className="chip chip-icon" onClick={() => setQ(r)}><ClockIco/>{r}</button>)}
            <button className="chip" onClick={() => { setRecent([]); localStorage.removeItem(RECENT); }}>Clear</button>
          </div>
        ) : (
          <div className="chip-row" style={{ marginTop: 10 }}>
            <button className={`chip${!store && !category ? ' active' : ''}`} aria-pressed={!store && !category}
              onClick={() => setFilters(f => ({ ...f, store: '', category: '' }))}>All</button>
            {SUPERMARKETS.map(s => (
              <button key={s} className={`chip${store === s ? ' active' : ''}`} aria-pressed={store === s} onClick={() => toggle('store', s)}>{s}</button>
            ))}
          </div>
        )}
        <div className="chip-row">
          {CATEGORIES.map(c => (
            <button key={c.name} className={`chip chip-icon${category === c.name ? ' active' : ''}`} aria-pressed={category === c.name}
              onClick={() => toggle('category', c.name)}>
              <CategoryIcon category={c.name} size={20}/> {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="list-head">
        <span className="ellipsis">{heading}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {loading && results.length > 0 && <Spinner/>}
          <select aria-label="Sort by" value={sort} onChange={e => setFilters(f => ({ ...f, sort: e.target.value }))}
            style={{ width: 'auto', padding: '6px 8px', fontSize: 13, fontWeight: 600 }}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </span>
      </div>

      <div style={{ paddingBottom: 8, opacity: loading && results.length ? 0.55 : 1, transition: 'opacity .15s' }}>
        {loading && !results.length ? [1, 2, 3, 4].map(i => <SkeletonProductCard key={i}/>)
          : results.length ? results.map(p => <ProductCard key={p.id} product={p} onClick={nav.openProduct}/>)
            : state === 'failed' ? (
              <Empty category={category} title="Couldn’t search just now">
                Check your connection and try again.<br/>
                <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => setFilters(f => ({ ...f }))}>Try again</button>
              </Empty>
            ) : sort ? (
              <Empty category={category} title="No reviews here yet">
                These sorts only show reviewed products.<br/>
                <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => setFilters(f => ({ ...f, sort: '' }))}>Show everything</button>
              </Empty>
            ) : (
              <Empty category={category} title="No results found">
                {store || category ? 'Nothing matches with these filters on.' : 'Try fewer words, or scan the barcode.'}<br/>
                {(store || category)
                  ? <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => setFilters({ store: '', category: '', sort: '' })}>Clear filters</button>
                  : <button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => nav.open({ type: 'scan' })}>Scan a barcode</button>}
              </Empty>
            )}
        <div ref={sentinel} style={{ height: 1 }}/>
        {loadingMore && <SkeletonProductCard/>}
        {!loading && !hasMore && results.length > PAGE && <div className="list-end">That’s everything</div>}
      </div>
    </div>
  );
}
