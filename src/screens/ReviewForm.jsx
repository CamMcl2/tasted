import { useEffect, useRef, useState } from 'react';
import { ATTRIBUTES, SUPERMARKETS, TAGS, attributesFor } from '../catalog.js';
import { AttributeSlider } from '../ReviewBits.jsx';
import { supabase, run, friendlyError } from '../lib/supabase.js';
import { parsePrice } from '../lib/format.js';
import { myReview } from '../lib/reviews.js';
import { photoUrl, removePhoto, uploadPhoto } from '../lib/photos.js';
import { useToast } from '../contexts.js';
import { ProductImage, Sheet, SheetHead, Spinner, StarPicker, Toggle } from '../ui.jsx';

// Half-written reviews survive closing the sheet by accident.
const drafts = new Map();

const optional = text => <span style={{ textTransform: 'none', fontWeight: 400, letterSpacing: 0 }}>· {text}</span>;

function startingValues(product, existing) {
  if (existing) return {
    taste: existing.taste_rating, value: existing.value_rating, quality: existing.quality_rating,
    buyAgain: existing.would_buy_again, attrs: existing.attributes || {}, tags: existing.tags || [],
    store: existing.store || '', price: existing.price_paid != null ? Number(existing.price_paid).toFixed(2) : '',
    text: existing.text || '', anon: existing.is_anonymous, photo: existing.photo_url,
  };
  return {
    taste: 0, value: 0, quality: 0, buyAgain: null, attrs: {}, tags: [], text: '', anon: false, photo: null,
    store: product._receipt?.store || product.stores?.[0] || '',
    price: product._receipt?.price ? product._receipt.price.toFixed(2) : '',
  };
}

export default function ReviewSheet(props) {
  const known = props.existing !== undefined;
  const [existing, setExisting] = useState(props.existing);
  const [ready, setReady] = useState(known);
  const { product } = props;
  useEffect(() => {
    if (!known) myReview(product.id).then(r => setExisting(r || undefined), () => {}).finally(() => setReady(true));
  }, [known, product.id]);
  return ready ? <ReviewForm {...props} existing={existing}/> : null;
}

function ReviewForm({ product, existing, onClose, onSaved, z }) {
  const showToast = useToast();
  const draftKey = `${product.id}:${existing?.id || 'new'}`;
  const [form, setForm] = useState(() => drafts.get(draftKey) || startingValues(product, existing));
  const usual = attributesFor(product.category);
  const [attrKeys, setAttrKeys] = useState(() => [...usual, ...Object.keys(form.attrs).filter(k => ATTRIBUTES[k] && !usual.includes(k))]);
  const [showMore, setShowMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const set = fields => setForm(f => ({ ...f, ...fields }));
  useEffect(() => { drafts.set(draftKey, form); }, [draftKey, form]);

  const ready = form.taste && form.value && form.quality;
  const extra = Object.keys(ATTRIBUTES).filter(k => !attrKeys.includes(k));
  const setAttr = (k, v) => setForm(f => {
    const attrs = { ...f.attrs };
    if (v === null) delete attrs[k]; else attrs[k] = v;
    return { ...f, attrs };
  });

  async function addPhoto(file) {
    if (!file) return;
    setUploading(true); setError('');
    try {
      const name = await uploadPhoto(file);
      if (form.photo && form.photo !== existing?.photo_url) removePhoto(form.photo);
      set({ photo: name });
    } catch { setError('Couldn’t add that photo. Try another one, or check your signal.'); } finally { setUploading(false); }
  }

  async function submit(e) {
    e.preventDefault();
    if (!ready) return;
    const price = parsePrice(form.price);
    if (Number.isNaN(price)) { setError('That price doesn’t look right. Use pounds and pence, like 2.50.'); return; }
    setSaving(true); setError('');
    const row = {
      taste_rating: form.taste, value_rating: form.value, quality_rating: form.quality, text: form.text.trim() || null,
      is_anonymous: form.anon, attributes: form.attrs, would_buy_again: form.buyAgain, store: form.store || null,
      price_paid: price, tags: form.tags, photo_url: form.photo,
    };
    try {
      if (existing) await run(supabase.from('reviews').update(row).eq('id', existing.id).select('id').single());
      else await run(supabase.from('reviews').insert({ ...row, product_id: product.id }));
      if (existing?.photo_url && existing.photo_url !== form.photo) removePhoto(existing.photo_url);
      drafts.delete(draftKey);
      showToast(existing ? 'Review updated' : 'Review posted, thanks!');
      onSaved();
      onClose();
    } catch (err) {
      setError(friendlyError(err, 'Couldn’t save your review. Please try again.'));
      setSaving(false);
    }
  }

  return (
    <Sheet label={existing ? 'Edit your review' : 'Write a review'} onClose={onClose} z={z}>
      <SheetHead title={existing ? 'Edit your review' : 'Review'} onClose={onClose}/>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 10, background: 'var(--surface2)', borderRadius: 12, marginBottom: 20 }}>
        <div style={{ width: 48, height: 48, borderRadius: 8, overflow: 'hidden', background: '#fff', flexShrink: 0 }}><ProductImage product={product} emojiSize={24}/></div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, lineHeight: 1.3 }}>{product.name}</div>
          <div className="muted" style={{ fontSize: 13 }}>{[product.brand, product.category].filter(Boolean).join(' · ')}</div>
        </div>
      </div>

      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div>
          <div className="field-label">Your rating</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <StarPicker label="Taste" value={form.taste} onChange={taste => set({ taste })}/>
            <StarPicker label="Value for money" value={form.value} onChange={value => set({ value })}/>
            <StarPicker label="Quality" value={form.quality} onChange={quality => set({ quality })}/>
          </div>
        </div>

        <div>
          <div className="field-label">Would you buy it again?</div>
          <div className="pill-toggle">
            <button type="button" aria-pressed={form.buyAgain === true} className={form.buyAgain === true ? 'on-yes' : ''} onClick={() => set({ buyAgain: form.buyAgain === true ? null : true })}>Yes</button>
            <button type="button" aria-pressed={form.buyAgain === false} className={form.buyAgain === false ? 'on-no' : ''} onClick={() => set({ buyAgain: form.buyAgain === false ? null : false })}>No</button>
          </div>
        </div>

        <div>
          <div className="field-label">Taste profile {optional('slide or skip')}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {attrKeys.map(k => (
              <AttributeSlider key={k} attrKey={k} value={form.attrs[k] ?? null} onChange={v => setAttr(k, v)}
                onRemove={usual.includes(k) ? null : () => { setAttr(k, null); setAttrKeys(prev => prev.filter(x => x !== k)); }}/>
            ))}
          </div>
          {extra.length > 0 && (showMore ? (
            <div className="chip-row" style={{ flexWrap: 'wrap', marginTop: 10 }}>
              {extra.map(k => <button type="button" key={k} className="chip" onClick={() => { setAttrKeys(prev => [...prev, k]); setShowMore(false); }}>+ {ATTRIBUTES[k].label}</button>)}
            </div>
          ) : <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => setShowMore(true)}>+ Rate something else</button>)}
        </div>

        <div>
          <div className="field-label">Quick tags</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {TAGS.map(t => (
              <button type="button" key={t} aria-pressed={form.tags.includes(t)} className={`chip${form.tags.includes(t) ? ' active' : ''}`}
                onClick={() => set({ tags: form.tags.includes(t) ? form.tags.filter(x => x !== t) : [...form.tags, t] })}>{t}</button>
            ))}
          </div>
        </div>

        <div>
          <div className="field-label">Where and how much {optional('optional')}</div>
          <div className="chip-row" style={{ flexWrap: 'wrap' }}>
            {SUPERMARKETS.map(s => <button type="button" key={s} aria-pressed={form.store === s} className={`chip${form.store === s ? ' active' : ''}`} onClick={() => set({ store: form.store === s ? '' : s })}>{s}</button>)}
          </div>
          <div style={{ position: 'relative', marginTop: 8, maxWidth: 160 }}>
            <span className="muted" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}>£</span>
            <input inputMode="decimal" aria-label="Price paid in pounds" placeholder="Price paid" value={form.price}
              onChange={e => set({ price: e.target.value.replace(',', '.').replace(/[^0-9.]/g, '').slice(0, 7) })} style={{ paddingLeft: 26 }}/>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <label htmlFor="review-text" className="field-label" style={{ marginBottom: 0 }}>Anything else? {optional('optional')}</label>
            <span style={{ fontSize: 13, color: form.text.length > 480 ? 'var(--danger)' : 'var(--muted)' }}>{form.text.length}/500</span>
          </div>
          <textarea id="review-text" value={form.text} maxLength={500} rows={3} style={{ resize: 'vertical' }}
            onChange={e => set({ text: e.target.value })} placeholder="What stood out? Other shoppers will thank you."/>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { addPhoto(e.target.files?.[0]); e.target.value = ''; }}/>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 10 }}>
            {form.photo && <img className="photo-thumb" src={photoUrl(form.photo)} alt="Your photo"/>}
            <button type="button" className="btn btn-secondary btn-sm" disabled={uploading} onClick={() => fileRef.current.click()}>
              {uploading ? <><Spinner size={14}/> Adding photo…</> : form.photo ? 'Change photo' : 'Add a photo'}
            </button>
            {form.photo && !uploading && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (form.photo !== existing?.photo_url) removePhoto(form.photo); set({ photo: null }); }}>Remove</button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Post anonymously</div>
            <div className="muted" style={{ fontSize: 13 }}>Your name won’t appear. You can still edit it later.</div>
          </div>
          <Toggle label="Post anonymously" checked={form.anon} onChange={anon => set({ anon })}/>
        </div>

        <div style={{ position: 'sticky', bottom: 'calc(-32px - env(safe-area-inset-bottom,0px))', background: 'var(--surface)', padding: '10px 0', zIndex: 5 }}>
          {error && <p className="error-note" role="alert" style={{ marginBottom: 10 }}>{error}</p>}
          <button className="btn btn-primary btn-full" style={{ height: 50 }} disabled={saving || uploading || !ready}>
            {saving ? 'Saving…' : !ready ? 'Rate taste, value and quality to post' : existing ? 'Save changes' : 'Post review'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
