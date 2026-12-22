import { useEffect, useState } from 'react';
import { cleanSearch, findSimilar, searchProducts } from '../lib/products.js';
import { productScore } from '../lib/format.js';
import { ScoreBadge } from '../ReviewBits.jsx';
import { useNav } from '../contexts.js';
import { CompareIco, Empty, ProductImage, RatingBar, SearchIco, SkeletonProductCard, XIco } from '../ui.jsx';

// Live suggestions while typing. Shared with the shopping list.
export function useProductSearch(query, limit = 8) {
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const q = cleanSearch(query);
    if (q.length < 2) { setResults([]); setSearching(false); return; }
    let live = true;
    setSearching(true);
    const t = setTimeout(() => {
      searchProducts({ q })
        .then(rows => { if (live) setResults(rows.slice(0, limit)); }, () => { if (live) setResults([]); })
        .finally(() => { if (live) setSearching(false); });
    }, 150);
    return () => { live = false; clearTimeout(t); };
  }, [query, limit]);
  return { results, searching };
}

const byScore = (a, b) => productScore(b) - productScore(a) || (b.review_count || 0) - (a.review_count || 0);
const best = (list, key) => list.reduce((b, p) => (!b || Number(p[key]) > Number(b[key]) ? p : b), null);

export default function CompareScreen({ params, reviewsVersion }) {
  const nav = useNav();
  const [tab, setTab] = useState('same');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(params.product || null);
  const [lists, setLists] = useState(null);     // { same, aisle } once loaded
  const { results, searching } = useProductSearch(query, 6);

  useEffect(() => { if (params.product) { setSelected(params.product); setTab('same'); } }, [params]);

  useEffect(() => {
    if (!selected) return;
    let live = true;
    setLists(null);
    Promise.allSettled([findSimilar(selected), searchProducts({ category: selected.category || '' })]).then(([similar, aisle]) => {
      if (!live) return;
      const same = (similar.value || []).slice(0, 20);
      setLists({
        same: same.length ? [selected, ...same].sort(byScore) : [],
        aisle: (aisle.value || []).filter(p => p.id !== selected.id && !same.some(s => s.id === p.id)).slice(0, 20).sort(byScore),
      });
    });
    return () => { live = false; };
  }, [selected, reviewsVersion]);

  const list = lists?.[tab] || [];
  const rated = list.filter(p => p.review_count > 0);
  // "Best" only means something when there's more than one to choose from.
  const bestRated = rated.length > 1 ? best(rated, 'score') : null;
  const bestValue = rated.length > 1 ? best(rated, 'avg_value') : null;

  return (
    <div className="screen">
      <div className="screen-head">
        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 12 }}>Compare</h1>
        <div className="search-wrap">
          <SearchIco/>
          <input type="search" autoComplete="off" aria-label="Find a product to compare" placeholder="Search for a product to compare…" value={query} onChange={e => setQuery(e.target.value)}/>
          {query && <button className="search-clear" aria-label="Clear search" onClick={() => setQuery('')}>×</button>}
        </div>
        {query.trim().length >= 2 && (
          <div className="dropdown">
            {results.length === 0
              ? <div className="muted" style={{ padding: '12px 14px', fontSize: 14 }}>{searching ? 'Searching…' : 'No matches'}</div>
              : results.map(p => (
                <button key={p.id} className="dropdown-row" onClick={() => { setSelected(p); setQuery(''); setTab('same'); }}>
                  <div style={{ width: 40, height: 40, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}><ProductImage product={p} emojiSize={18}/></div>
                  <div style={{ minWidth: 0 }}>
                    <div className="ellipsis" style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                    <div className="muted ellipsis" style={{ fontSize: 12 }}>{[p.brand, p.category].filter(Boolean).join(' · ')}</div>
                  </div>
                </button>
              ))}
          </div>
        )}
      </div>

      {!selected ? (
        <div className="muted" style={{ textAlign: 'center', padding: '64px 24px' }}>
          <div style={{ color: 'var(--accent)', marginBottom: 16, display: 'flex', justifyContent: 'center', transform: 'scale(2.4)', height: 56, alignItems: 'center' }}><CompareIco/></div>
          <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 8, color: 'var(--text)' }}>Compare products</div>
          <div style={{ fontSize: 14 }}>Search for a product above, or tap Compare on any product page. We’ll line it up against the same thing from other brands and supermarkets.</div>
        </div>
      ) : (
        <div style={{ padding: 16 }}>
          <div className="card" style={{ padding: 12, marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
            <div style={{ width: 52, height: 52, borderRadius: 10, overflow: 'hidden', flexShrink: 0 }}><ProductImage product={selected} emojiSize={24}/></div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700 }}>{selected.name}</div>
              <div className="muted" style={{ fontSize: 13 }}>{[selected.brand, selected.category].filter(Boolean).join(' · ')}</div>
            </div>
            <button className="icon-btn" onClick={() => setSelected(null)} aria-label="Clear"><XIco/></button>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
            {[['same', 'Similar products'], ['aisle', `More in ${selected.category || 'this aisle'}`]].map(([v, l]) => (
              <button key={v} aria-pressed={tab === v} className={`btn btn-sm ${tab === v ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setTab(v)}>{l}</button>
            ))}
          </div>

          {!lists ? <div style={{ margin: '0 -16px' }}>{[1, 2, 3].map(i => <SkeletonProductCard key={i}/>)}</div>
            : !list.length ? <Empty category={selected.category} title="Nothing to compare yet">We couldn’t find anything like this in the catalogue.</Empty>
              : list.map(p => {
                const reviewed = p.review_count > 0;
                return (
                  <button key={p.id} className="card" onClick={() => nav.openProduct(p)}
                    style={{ display: 'block', width: '100%', textAlign: 'left', color: 'inherit', padding: 12, marginBottom: 10, outline: p.id === selected.id ? '2px solid var(--accent)' : undefined }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 48, height: 48, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}><ProductImage product={p} emojiSize={22}/></div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</div>
                        <div className="muted" style={{ fontSize: 12 }}>{[p.brand, (p.stores || []).join(', ')].filter(Boolean).join(' · ')}</div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                          {p.id === selected.id && <span className="badge badge-accent">Your pick</span>}
                          {bestRated?.id === p.id && <span className="badge badge-amber">Best rated</span>}
                          {bestValue?.id === p.id && <span className="badge badge-success">Best value</span>}
                          {p.avg_price > 0 && <span className="badge" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>about £{Number(p.avg_price).toFixed(2)}</span>}
                        </div>
                      </div>
                      {reviewed ? <ScoreBadge value={productScore(p)}/> : <div className="muted" style={{ fontSize: 11, maxWidth: 64, textAlign: 'center', flexShrink: 0 }}>No reviews yet</div>}
                    </div>
                    {reviewed && (
                      <div style={{ marginTop: 10 }}>
                        <RatingBar label="Taste" value={Number(p.avg_taste) || 0}/>
                        <RatingBar label="Value" value={Number(p.avg_value) || 0}/>
                        <RatingBar label="Quality" value={Number(p.avg_quality) || 0}/>
                      </div>
                    )}
                  </button>
                );
              })}
        </div>
      )}
    </div>
  );
}
