import { useCallback, useEffect, useMemo, useState } from 'react';
import { CategoryIcon } from '../CategoryIcon.jsx';
import { ReviewAttributeChips, ScoreBadge, TasteProfile, scoreColour } from '../ReviewBits.jsx';
import { supabase, run, friendlyError } from '../lib/supabase.js';
import { findSimilar, loadProduct } from '../lib/products.js';
import { myReview, productReviews } from '../lib/reviews.js';
import { photoUrl, removePhoto } from '../lib/photos.js';
import { average, initialsOf, plural, productScore, timeAgo } from '../lib/format.js';
import { useAuth, useList, useNav, useToast } from '../contexts.js';
import {
  Avatar, BackIco, CheckIco, CompareIco, Empty, OffCredit, PlusIco, ProductImage, ProductTile, RatingBar, ShareIco,
  Sheet, ThumbIco,
} from '../ui.jsx';

export default function ProductPage({ id, product: initial, reviewsVersion, onReviewsChanged, onClose, z }) {
  const { user } = useAuth();
  const nav = useNav();
  const showToast = useToast();
  const list = useList();
  const [product, setProduct] = useState(initial || null);
  const [state, setState] = useState('loading');       // loading | ready | missing | failed
  const [reviews, setReviews] = useState([]);
  const [mine, setMine] = useState(null);
  const [voted, setVoted] = useState([]);
  const [following, setFollowing] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [sort, setSort] = useState('helpful');
  const uid = user?.id;

  const load = useCallback(async () => {
    try {
      const [row, all, own] = await Promise.all([
        loadProduct(id), productReviews(id), uid ? myReview(id).catch(() => null) : null,
      ]);
      if (!row) { setState('missing'); return; }
      setProduct(p => ({ ...p, ...row }));
      setReviews(all); setMine(own); setState('ready');
    } catch { setState('failed'); }
  }, [id, uid]);
  useEffect(() => { load(); }, [load, reviewsVersion]);

  useEffect(() => {
    if (!uid) { setVoted([]); setFollowing([]); return; }
    let live = true;
    Promise.all([
      run(supabase.from('review_votes').select('review_id,reviews!inner(product_id)').eq('reviews.product_id', id)),
      run(supabase.from('follows').select('following_id').eq('follower_id', uid)),
    ]).then(([votes, follows]) => {
      if (!live) return;
      setVoted(votes.map(v => v.review_id)); setFollowing(follows.map(f => f.following_id));
    }, () => {});
    return () => { live = false; };
  }, [id, uid]);

  const name = product?.name;
  useEffect(() => {
    if (state !== 'ready') return;
    let live = true;
    findSimilar(product).then(rows => {
      if (live) setSimilar(rows.sort((a, b) => productScore(b) - productScore(a)).slice(0, 10));
    }, () => {});
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it becomes a different product
  }, [state, id]);
  useEffect(() => {
    if (!name) return;
    const before = document.title;
    document.title = `${name} · Tasted`;
    return () => { document.title = before; };
  }, [name]);

  const others = useMemo(() => {
    const score = r => (following.includes(r.user_id) ? 1000 : 0) + r.helpful_count;
    const rows = reviews.filter(r => r.id !== mine?.id);
    return sort === 'helpful' ? rows.sort((a, b) => score(b) - score(a) || new Date(b.created_at) - new Date(a.created_at)) : rows;
  }, [reviews, mine, following, sort]);

  if (!product) return (
    <Sheet label="Product" onClose={onClose} z={z} tall>
      <div className="modal-handle"/>
      {state === 'loading' ? <div className="skeleton" style={{ height: 320 }}/>
        : state === 'missing' ? <Empty title="We can’t find that product">It may have been removed. Try searching for it instead.</Empty>
          : <Empty title="Couldn’t load this product">Check your connection and try again.<br/><button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => { setState('loading'); load(); }}>Try again</button></Empty>}
      <button className="btn btn-secondary btn-full" onClick={onClose}>Close</button>
    </Sheet>
  );

  const count = Math.max(product.review_count || 0, reviews.length);
  const inList = list.isInList(product.id);

  function review() {
    const layer = { type: 'review', product, existing: mine || undefined };
    if (user) nav.open(layer);
    else nav.open({ type: 'auth', reason: 'Sign in to review. It takes a minute, and you can still post anonymously.', next: layer });
  }
  function toggleList() {
    if (inList) { list.removeProduct(product.id); showToast('Taken off your list'); }
    else { list.addProduct(product); showToast('Added to your list'); }
  }
  async function share() {
    const url = `${window.location.origin}/?p=${product.id}`;
    try {
      if (navigator.share) await navigator.share({ title: product.name, text: `${product.name} on Tasted`, url });
      else { await navigator.clipboard.writeText(url); showToast('Link copied'); }
    } catch (err) { if (err?.name !== 'AbortError') showToast('Couldn’t share that'); }
  }
  async function vote(r) {
    if (!user) { nav.open({ type: 'auth', reason: 'Sign in to mark reviews as helpful.' }); return; }
    const had = voted.includes(r.id);
    const apply = on => {
      setVoted(v => (on ? [...v, r.id] : v.filter(x => x !== r.id)));
      setReviews(rows => rows.map(x => (x.id === r.id ? { ...x, helpful_count: Math.max(0, x.helpful_count + (on ? 1 : -1)) } : x)));
    };
    apply(!had);
    try {
      await run(had ? supabase.from('review_votes').delete().eq('review_id', r.id) : supabase.from('review_votes').insert({ review_id: r.id }));
    } catch (err) { apply(had); showToast(friendlyError(err)); }
  }
  function report(target) {
    const layer = { type: 'report', ...target };
    nav.open(user ? layer : { type: 'auth', reason: 'Sign in to report something.', next: layer });
  }
  async function deleteMine() {
    try {
      await run(supabase.from('reviews').delete().eq('id', mine.id));
      if (mine.photo_url) removePhoto(mine.photo_url);
      setMine(null);
      showToast('Review deleted');
      onReviewsChanged();
    } catch (err) { showToast(friendlyError(err, 'Couldn’t delete that. Please try again.')); }
  }

  return (
    <Sheet label={product.name} onClose={onClose} z={z} tall flush>
      <div className="sheet-back">
        <button onClick={onClose} aria-label="Back"><BackIco/></button>
        <button className="sheet-share" style={{ left: 'auto', right: 12 }} onClick={share} aria-label="Share"><ShareIco/></button>
      </div>
      <div style={{ height: 220 }}><ProductImage product={product} emojiSize={80} className="product-hero"/></div>

      <div style={{ padding: '20px 20px 0' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>{product.name}</h1>
            <p className="muted" style={{ marginTop: 4, fontSize: 14 }}>{product.brand}</p>
            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              {product.category && <span className="badge" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}><CategoryIcon category={product.category} size={16} plain/> {product.category}</span>}
              {(product.stores || []).map(s => <span key={s} className="badge badge-accent">{s}</span>)}
            </div>
          </div>
          <div style={{ textAlign: 'center', flexShrink: 0 }}>
            <ScoreBadge value={productScore(product)} size="lg"/>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{plural(count, 'review')}</div>
          </div>
        </div>

        {count > 0 ? <>
          {(product.buy_again_pct != null || product.avg_price > 0) && (
            <div className="stat-row">
              {product.buy_again_pct != null && <div className="stat"><b style={{ color: product.buy_again_pct >= 60 ? 'var(--success)' : 'var(--text)' }}>{product.buy_again_pct}%</b><span>would buy again</span></div>}
              {product.avg_price > 0 && <div className="stat"><b>£{Number(product.avg_price).toFixed(2)}</b><span>average price paid</span></div>}
            </div>
          )}
          {product.top_tags?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
              {product.top_tags.map(t => <span key={t} className="badge badge-accent">{t}</span>)}
            </div>
          )}
          <div style={{ background: 'var(--surface2)', borderRadius: 12, padding: '14px 14px 4px', marginBottom: 16 }}>
            <RatingBar label="Taste" value={Number(product.avg_taste) || 0}/>
            <RatingBar label="Value" value={Number(product.avg_value) || 0}/>
            <RatingBar label="Quality" value={Number(product.avg_quality) || 0}/>
          </div>
          {Object.keys(product.attribute_stats || {}).length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <h2 className="section-title" style={{ marginBottom: 12 }}>Taste profile</h2>
              <TasteProfile stats={product.attribute_stats}/>
            </div>
          )}
        </> : state === 'ready' && (
          <div style={{ background: 'var(--accent-light)', borderRadius: 12, padding: 16, marginBottom: 16, textAlign: 'center' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>No reviews yet</div>
            <div className="muted" style={{ fontSize: 14, marginBottom: 12 }}>Tried it? It takes about 20 seconds.</div>
            <button className="btn btn-primary" onClick={review}>Be the first to review</button>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          <button className="btn btn-secondary" style={{ flex: 1, ...(inList ? { background: 'var(--success-bg)', color: 'var(--success)' } : {}) }} aria-pressed={inList} onClick={toggleList}>
            {inList ? <CheckIco/> : <PlusIco/>} {inList ? 'On your list' : 'Add to list'}
          </button>
          <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => nav.goTab('compare', { product })}><CompareIco/> Compare</button>
        </div>

        {mine && (
          <div style={{ marginBottom: 20 }}>
            <h2 className="section-title">Your review</h2>
            <ReviewCard review={mine} mine onEdit={review} onDelete={deleteMine}/>
          </div>
        )}

        {(count > 0 || state !== 'ready') && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <h2 className="section-title">{mine ? 'Other reviews' : 'Reviews'}</h2>
            {!mine && state === 'ready' && <button className="btn btn-primary btn-sm" onClick={review}>Write a review</button>}
          </div>
        )}
        {state === 'loading' && <div className="skeleton" style={{ height: 90, marginBottom: 12 }}/>}
        {state === 'failed' && <p className="note">Couldn’t load the reviews. <button className="text-link" onClick={load}>Try again</button></p>}
        {state === 'missing' && <p className="note">This product is no longer in the catalogue.</p>}
        {others.length > 1 && (
          <div className="chip-row">
            {[['helpful', 'Most helpful'], ['newest', 'Newest']].map(([k, label]) => (
              <button key={k} aria-pressed={sort === k} className={`chip${sort === k ? ' active' : ''}`} onClick={() => setSort(k)}>{label}</button>
            ))}
          </div>
        )}
        {others.map(r => (
          <ReviewCard key={r.id} review={r} followed={following.includes(r.user_id)} voted={voted.includes(r.id)}
            onVote={() => vote(r)} onReport={() => report({ review: r })} onPerson={r.user_id ? () => nav.openProfile(r.user_id) : null}/>
        ))}
        {state === 'ready' && mine && !others.length && <p className="muted" style={{ fontSize: 14 }}>Nobody else has reviewed this yet.</p>}
      </div>

      {similar.length > 0 && <>
        <div className="section-head" style={{ padding: '24px 20px 8px' }}><h2 className="section-title">Similar products</h2></div>
        <div className="h-scroll" style={{ padding: '0 20px 8px' }}>{similar.map(p => <ProductTile key={p.id} product={p} onClick={nav.openProduct}/>)}</div>
      </>}

      <div style={{ padding: '0 20px' }}>
        <OffCredit product={product}/>
        <button className="text-link" style={{ fontSize: 13, marginTop: 12 }} onClick={() => report({ product })}>Something wrong with these details? Tell us</button>
      </div>
    </Sheet>
  );
}

function ReviewCard({ review: r, mine, followed, voted, onVote, onReport, onPerson, onEdit, onDelete }) {
  const [confirming, setConfirming] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const name = r.is_anonymous ? 'Anonymous' : mine ? 'You' : r.users?.display_name || 'Tasted user';
  const score = average(r.taste_rating, r.value_rating, r.quality_rating);
  const facts = [r.store, r.price_paid != null && `£${Number(r.price_paid).toFixed(2)}`,
    r.would_buy_again === true && 'Would buy again', r.would_buy_again === false && 'Wouldn’t buy again'].filter(Boolean);
  return (
    <article style={{ padding: '14px 0', borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <Avatar initials={r.is_anonymous ? '?' : mine ? 'You' : initialsOf(name)} size={34}/>
        <div style={{ flex: 1, minWidth: 0 }}>
          {onPerson ? <button style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }} onClick={onPerson}>{name}</button>
            : <div style={{ fontWeight: 700, fontSize: 14 }}>{mine && r.is_anonymous ? 'You, posted anonymously' : name}</div>}
          <div className="muted" style={{ fontSize: 12 }}>{timeAgo(r.created_at)}{r.updated_at ? ' · edited' : ''}{followed ? ' · you follow them' : ''}</div>
        </div>
        <b style={{ color: scoreColour(score), fontSize: 18 }} aria-label={`${score.toFixed(1)} out of 5`}>{score.toFixed(1)}</b>
      </div>
      {r.text && <p style={{ fontSize: 15, marginBottom: 8, overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{r.text}</p>}
      {r.photo_url && (
        <button aria-label={zoomed ? 'Make photo smaller' : 'Make photo bigger'} onClick={() => setZoomed(v => !v)} style={{ display: 'block', marginBottom: 8, padding: 0, width: zoomed ? '100%' : 'auto' }}>
          <img className="photo-thumb" loading="lazy" src={photoUrl(r.photo_url)} alt="From this review" style={zoomed ? { width: '100%', height: 'auto' } : undefined}/>
        </button>
      )}
      <ReviewAttributeChips attributes={r.attributes}/>
      {r.tags?.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>{r.tags.map(t => <span key={t} className="badge badge-accent">{t}</span>)}</div>}
      <div className="muted" style={{ fontSize: 13 }}>
        Taste {r.taste_rating} · Value {r.value_rating} · Quality {r.quality_rating}{facts.length ? ` · ${facts.join(' · ')}` : ''}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
        {mine ? (confirming ? <>
          <span style={{ fontSize: 14, flex: 1 }}>Delete this review?</span>
          <button className="btn btn-danger btn-sm" onClick={onDelete}>Delete</button>
          <button className="btn btn-secondary btn-sm" onClick={() => setConfirming(false)}>Keep</button>
        </> : <>
          <button className="btn btn-secondary btn-sm" onClick={onEdit}>Edit</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirming(true)}>Delete</button>
          {r.helpful_count > 0 && <span className="muted" style={{ fontSize: 13, marginLeft: 'auto' }}>{plural(r.helpful_count, 'person').replace('persons', 'people')} found this helpful</span>}
        </>) : <>
          <button className={`btn btn-sm ${voted ? 'btn-primary' : 'btn-secondary'}`} aria-pressed={voted} onClick={onVote}><ThumbIco f={voted}/> Helpful{r.helpful_count > 0 ? ` (${r.helpful_count})` : ''}</button>
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={onReport}>Report</button>
        </>}
      </div>
    </article>
  );
}
