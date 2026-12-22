// Shared building blocks: icons, images, cards, sheets.
import { useState, useEffect, useRef } from 'react';
import { CategoryIcon, categoryTint } from './CategoryIcon.jsx';
import { ScoreBadge } from './ReviewBits.jsx';
import { plural, productScore } from './lib/format.js';

// ── Icons ────────────────────────────────────────────────────
export const Icon = ({ d, size=22, strokeWidth=2, fill='none', stroke='currentColor', ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke}
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...p}>
    {Array.isArray(d) ? d.map((dd,i)=><path key={i} d={dd}/>) : <path d={d}/>}
  </svg>
);

export const HomeIco    = ({a}) => <Icon fill={a?'currentColor':'none'} d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z M9 22V12h6v10"/>;
export const SearchIco  = () => <Icon d={['M11 11m-8 0a8 8 0 1016 0 8 8 0 00-16 0','M21 21l-4.35-4.35']}/>;
export const CompareIco = () => <Icon d={['M9 3H5a2 2 0 00-2 2v14a2 2 0 002 2h4','M19 3h-4a2 2 0 00-2 2v14a2 2 0 002 2h4a2 2 0 002-2V5a2 2 0 00-2-2z']}/>;
export const ListIco    = ({a}) => <Icon fill={a?'currentColor':'none'} d={['M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2','M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2','M9 12h6M9 16h4']}/>;
export const BarcodeIco = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
    <path d="M3 5v14M6 5v14M9.5 5v14M13 5v14M16 5v14M19 5v14M21 5v4M21 15v4M1 5v4M1 15v4"/>
  </svg>
);
export const BackIco    = () => <Icon d="M19 12H5M12 5l-7 7 7 7"/>;
export const PlusIco    = () => <Icon d="M12 5v14M5 12h14"/>;
export const CheckIco   = () => <Icon d="M20 6L9 17l-5-5"/>;
export const XIco       = () => <Icon d="M18 6L6 18M6 6l12 12"/>;
export const HeartIco   = ({f}) => <Icon fill={f?'#e53e3e':'none'} stroke={f?'#e53e3e':'currentColor'} d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>;
export const SettingsIco= () => <Icon d={['M12 15a3 3 0 100-6 3 3 0 000 6z','M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z']}/>;
export const ShareIco   = () => <Icon d={['M4 12v7a2 2 0 002 2h12a2 2 0 002-2v-7','M16 6l-4-4-4 4','M12 2v13']}/>;
export const ThumbIco   = ({f}) => <Icon size={16} fill={f?'currentColor':'none'} d={['M7 10v11','M7 10l4-8a3 3 0 013 3v4h5a2 2 0 012 2.3l-1.3 8a2 2 0 01-2 1.7H7H4a1 1 0 01-1-1v-9a1 1 0 011-1h3']}/>;
export const ClockIco   = () => <Icon size={16} d={['M12 3a9 9 0 100 18 9 9 0 000-18z','M12 7v5l3 2']}/>;
export const RepeatIco  = ({f}) => <Icon size={20} strokeWidth={f?2.6:2} d={['M17 2l4 4-4 4','M3 11V9a3 3 0 013-3h15','M7 22l-4-4 4-4','M21 13v2a3 3 0 01-3 3H3']}/>;

// ── Open Food Facts credit ───────────────────────────────────
// Product facts come from Open Food Facts under the Open Database Licence (ODbL);
// their photos are CC BY-SA. Both need a visible credit with links.
export const OFF_SITE   = 'https://world.openfoodfacts.org';
export const ODBL_URL   = 'https://opendatacommons.org/licenses/odbl/1-0/';
const CCBYSA_URL = 'https://creativecommons.org/licenses/by-sa/3.0/deed.en';
const isOffImage = url => !!url && url.includes('openfoodfacts.org');
export const extLink = { target:'_blank', rel:'noopener noreferrer' };
export function OffCredit({ product }) {
  const link = { color:'var(--muted)', textDecoration:'underline' };
  const code = product?.barcode;
  return (
    <div style={{fontSize:12,color:'var(--muted)',lineHeight:1.5,marginTop:20}}>
      {code && !product?.is_fresh ? (
        <>Product details from <a style={link} href={`${OFF_SITE}/product/${encodeURIComponent(code)}`} {...extLink}>Open Food Facts</a>
        {' '}(<a style={link} href={ODBL_URL} {...extLink}>ODbL</a>). Spotted a mistake? You can fix it there.</>
      ) : (
        <>Catalogue data from <a style={link} href={OFF_SITE} {...extLink}>Open Food Facts</a> (<a style={link} href={ODBL_URL} {...extLink}>ODbL</a>).</>
      )}
      {isOffImage(product?.image_url) && (
        <> Photo by Open Food Facts contributors, <a style={link} href={CCBYSA_URL} {...extLink}>CC BY-SA</a>.</>
      )}
    </div>
  );
}

export function AboutData() {
  const link = { color:'var(--accent)' };
  return (
    <div style={{fontSize:13,color:'var(--muted)',lineHeight:1.55}}>
      <div style={{fontWeight:600,fontSize:14,color:'var(--text)',marginBottom:6}}>About Tasted's product data</div>
      <p style={{marginBottom:8}}>
        Tasted's product catalogue contains data from <a style={link} href={OFF_SITE} {...extLink}>Open Food Facts</a>,
        {' '}available under the <a style={link} href={ODBL_URL} {...extLink}>Open Database License (ODbL)</a>.
        Individual product facts are under the Database Contents License, and product photos are by Open Food Facts
        contributors under <a style={link} href={CCBYSA_URL} {...extLink}>CC BY-SA</a>.
      </p>
      <p>We tidy names, sort products into aisles and tag supermarket own-label items. Reviews and ratings are written by
        Tasted users and are not part of the Open Food Facts data.</p>
    </div>
  );
}

// ── Images ───────────────────────────────────────────────────
// Open Food Facts serves several sizes; ask for the 400px one instead of full-size.
function productImageUrl(url) {
  if (!url) return null;
  if (url.includes('images.openfoodfacts.org')) return url.replace(/\.(full|\d+)\.jpg$/, '.400.jpg');
  return url;
}

export function ProductImage({ product, size, emojiSize = 32, className, style = {} }) {
  const [failed, setFailed] = useState(false);
  const src = productImageUrl(product?.image_url);
  useEffect(() => { setFailed(false); }, [src]);
  if (!src || failed) {
    return (
      <div className={className ? `${className}-placeholder` : undefined}
        style={{display:'flex',alignItems:'center',justifyContent:'center',
          width:'100%',height:'100%',background:categoryTint(product?.category),...style}}>
        <CategoryIcon category={product?.category} size={Math.round(emojiSize*1.5)} plain/>
      </div>
    );
  }
  return (
    <img src={src} alt={product?.name || ''} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      className={className} onError={() => setFailed(true)}
      style={{width:'100%',height:'100%',objectFit:'contain',background:'#fff',...style}}/>
  );
}

export function Avatar({ initials, size = 36, style }) {
  const colors = ['#4A7FA5', '#7A5FA5', '#A55F7A', '#3f8a60', '#8a6d45'];
  const known = initials && initials !== '?';
  return (
    <div aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: known ? colors[initials.charCodeAt(0) % colors.length] : '#7b8794', color: '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: size * 0.35, ...style }}>
      {initials || '?'}
    </div>
  );
}

// ── Inputs ───────────────────────────────────────────────────
export function StarPicker({ value, onChange, label }) {
  const [hover, setHover] = useState(0);
  return (
    <div>
      {label && <div style={{fontSize:13,color:'var(--muted)',marginBottom:6}}>{label}</div>}
      <div style={{display:'flex',gap:6}}>
        {[1,2,3,4,5].map(s => (
          <button type="button" key={s} aria-label={`${s} star${s>1?"s":""}`} aria-pressed={value===s}
            onPointerMove={e=>e.pointerType==='mouse'&&setHover(s)} onPointerLeave={()=>setHover(0)}
            onClick={()=>onChange(s)} style={{background:'none',border:'none',padding:2,cursor:'pointer'}}>
            <svg width="28" height="28" viewBox="0 0 24 24"
              fill={(hover||value)>=s?'#F5A623':'none'}
              stroke={(hover||value)>=s?'#F5A623':'#d1d5db'}
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={e=>onChange(e.target.checked)}/>
      <span className="toggle-track"/>
    </label>
  );
}

// ── Loading and ratings ──────────────────────────────────────
export function SkeletonProductCard() {
  return (
    <div className="card" style={{margin:'0 16px 12px',padding:12,display:'flex',gap:12}}>
      <div className="skeleton" style={{width:72,height:72,borderRadius:10,flexShrink:0}}/>
      <div style={{flex:1,display:'flex',flexDirection:'column',gap:8}}>
        <div className="skeleton" style={{height:16,width:'70%'}}/>
        <div className="skeleton" style={{height:13,width:'40%'}}/>
        <div className="skeleton" style={{height:13,width:'90%'}}/>
      </div>
    </div>
  );
}

export function RatingBar({ label, value }) {
  return (
    <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:10}}>
      <span style={{fontSize:13,color:'var(--muted)',width:52,flexShrink:0}}>{label}</span>
      <div className="rating-track"><div className="rating-fill" style={{width:`${(value/5)*100}%`}}/></div>
      <span style={{fontSize:13,fontWeight:600,width:26,textAlign:'right'}}>{value.toFixed(1)}</span>
    </div>
  );
}

export const Spinner = ({ size = 16 }) => <span className="mini-spinner" role="status" aria-label="Loading" style={{ width: size, height: size }}/>;

export function Empty({ category = 'Other', title, children }) {
  return (
    <div className="empty">
      <CategoryIcon category={category} size={64}/>
      <div style={{ fontWeight: 700, margin: '12px 0 4px', color: 'var(--text)' }}>{title}</div>
      <div style={{ fontSize: 14 }}>{children}</div>
    </div>
  );
}

// ── Product cards ────────────────────────────────────────────
export function ProductCard({ product, onClick }) {
  const reviews = product.review_count || 0;
  return (
    <button type="button" className="card product-card" onClick={() => onClick(product)}>
      <div style={{ display: 'flex', gap: 12, padding: 12, alignItems: 'center' }}>
        <div style={{ width: 72, height: 72, borderRadius: 10, flexShrink: 0, overflow: 'hidden', border: '1px solid var(--border)' }}>
          <ProductImage product={product}/>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="clamp2" style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3 }}>{product.name}</div>
          <div className="ellipsis muted" style={{ fontSize: 13, marginTop: 2 }}>
            {[product.brand, product.category].filter(Boolean).join(' · ')}
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {reviews > 0
              ? <span className="muted" style={{ fontSize: 12 }}>{plural(reviews, 'review')}</span>
              : <span className="badge" style={{ background: 'var(--surface2)', color: 'var(--muted)', fontSize: 11 }}>Be the first to review</span>}
            {product.buy_again_pct != null && reviews > 0 && (
              <span className="badge badge-success" style={{ fontSize: 11 }}>{product.buy_again_pct}% would buy again</span>
            )}
          </div>
        </div>
        <ScoreBadge value={productScore(product)}/>
      </div>
    </button>
  );
}

export function ProductTile({ product, onClick }) {
  return (
    <button type="button" className="card tile" onClick={() => onClick(product)}>
      <div style={{ height: 110, background: '#fff', position: 'relative' }}>
        <ProductImage product={product} emojiSize={40}/>
        {product.review_count > 0 && <div style={{ position: 'absolute', top: 6, right: 6 }}><ScoreBadge value={productScore(product)} size="sm"/></div>}
      </div>
      <div style={{ padding: 10 }}>
        <div className="clamp2" style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>{product.name}</div>
        <div className="ellipsis muted" style={{ fontSize: 11, marginTop: 2 }}>{product.brand}</div>
      </div>
    </button>
  );
}

// ── Sheets and full-screen views ─────────────────────────────
// Moves focus in when it opens, back when it closes, and closes on Escape.
function useDialog(onClose) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  const onKeyDown = e => { if (e.key === 'Escape') { e.stopPropagation(); close.current?.(); } };
  return { ref, onKeyDown, tabIndex: -1, role: 'dialog', 'aria-modal': true };
}

export function Sheet({ label, onClose, z = 200, tall, flush, children }) {
  const dialog = useDialog(onClose);
  return (
    <div className="modal-backdrop" style={{ zIndex: z }} onClick={e => e.target === e.currentTarget && onClose()}>
      <div {...dialog} aria-label={label} className={`modal-sheet${tall ? ' tall' : ''}`}
        style={flush ? { paddingLeft: 0, paddingRight: 0, paddingTop: 0 } : undefined}>
        {children}
      </div>
    </div>
  );
}

export function SheetHead({ title, onClose, children }) {
  return (<>
    <div className="modal-handle"/>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
      <h2 style={{ fontSize: 20, fontWeight: 800 }}>{title}</h2>
      <div style={{ display: 'flex' }}>{children}<button className="icon-btn" onClick={onClose} aria-label="Close"><XIco/></button></div>
    </div>
  </>);
}

export function Overlay({ label, onClose, z = 200, style, children }) {
  const dialog = useDialog(onClose);
  return <div {...dialog} aria-label={label} className="scan-overlay" style={{ zIndex: z, ...style }}>{children}</div>;
}
