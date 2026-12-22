import { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES, SUPERMARKETS } from '../catalog.js';
import { supabase, run, friendlyError } from '../lib/supabase.js';
import { isValidBarcode } from '../lib/barcode.js';
import { PRODUCT_COLS, clearSearchCache, lookupBarcode } from '../lib/products.js';
import { watchForBarcode } from '../lib/scanner.js';
import { useAuth, useNav, useToast } from '../contexts.js';
import { BackIco, Overlay, Spinner, XIco } from '../ui.jsx';

function cameraMessage(err) {
  if (err?.name === 'NotAllowedError') return 'Tasted can’t use your camera. Allow it in your browser’s settings for this site, or type the number under the barcode.';
  if (err?.name === 'NotFoundError') return 'We couldn’t find a camera. Type the number under the barcode instead.';
  return 'The camera wouldn’t start. Close any other app using it, or type the number under the barcode.';
}

export default function ScanScreen({ onClose, z }) {
  const nav = useNav();
  const { user } = useAuth();
  const [step, setStep] = useState('camera');        // camera | looking | missing | add
  const [code, setCode] = useState('');
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [slow, setSlow] = useState(false);
  const [torch, setTorch] = useState(null);          // null: this phone can't | false | true
  const video = useRef(null);
  const track = useRef(null);

  const found = useCallback(async value => {
    navigator.vibrate?.(60);
    setCode(value); setStep('looking');
    let result;
    try { result = await lookupBarcode(value); } catch { result = { reason: 'unavailable' }; }
    if (user) {
      supabase.from('scan_logs').insert({ barcode: value, product_id: result.product?.id || null }).then(() => {}, () => {});
    }
    if (result.product) nav.replaceTop({ type: 'product', id: result.product.id, product: result.product });
    else { setReason(result.reason || 'unknown'); setStep('missing'); }
  }, [nav, user]);
  const onFound = useRef(found);
  onFound.current = found;

  useEffect(() => {
    if (step !== 'camera') return;
    let stream; let stopWatching; let gone = false;
    const hint = setTimeout(() => setSlow(true), 12000);
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (gone) { stream.getTracks().forEach(t => t.stop()); return; }
        track.current = stream.getVideoTracks()[0];
        if (track.current.getCapabilities?.().torch) setTorch(false);
        video.current.srcObject = stream;
        await video.current.play();
        if (!gone) stopWatching = watchForBarcode(video.current, c => onFound.current(c));
      } catch (err) { if (!gone) setCameraError(cameraMessage(err)); }
    })();
    return () => {      // also runs once a code is read, so the camera goes off straight away
      gone = true;
      clearTimeout(hint);
      stopWatching?.();
      stream?.getTracks().forEach(t => t.stop());
      setTorch(null);
    };
  }, [step]);

  async function toggleTorch() {
    try { await track.current.applyConstraints({ advanced: [{ torch: !torch }] }); setTorch(!torch); } catch { setTorch(null); }
  }
  function submitTyped(e) {
    e.preventDefault();
    found(typed);
  }
  const again = () => { setSlow(false); setCameraError(''); setStep('camera'); };

  if (step === 'add') return <AddProduct code={code} z={z} onClose={onClose}/>;

  if (step === 'missing') return (
    <Overlay z={z} modal={false} label="Product not found" onClose={onClose} style={{ background: 'var(--bg)', padding: '24px 24px var(--nav-space)', textAlign: 'center' }}>
      <div style={{ maxWidth: 360 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>{reason === 'unavailable' ? 'Couldn’t check that one' : 'That one’s new to us'}</h1>
        <p className="muted" style={{ marginBottom: 24 }}>
          {reason === 'unavailable' ? 'The product lookup isn’t answering. Check your signal and try again.'
            : `We don’t have barcode ${code} yet. Add it and you’ll be the first to review it.`}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {reason === 'unavailable'
            ? <button className="btn btn-primary btn-full" style={{ height: 48 }} onClick={() => found(code)}>Try again</button>
            : <button className="btn btn-primary btn-full" style={{ height: 48 }}
                onClick={() => (user ? setStep('add') : nav.open({ type: 'auth', reason: 'Sign in to add a product.' }))}>Add this product</button>}
          <button className="btn btn-secondary btn-full" style={{ height: 48 }} onClick={again}>Scan something else</button>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </Overlay>
  );

  return (
    <Overlay z={z} modal={false} label="Scan a barcode" onClose={onClose} style={{ color: '#fff', padding: '24px 24px var(--nav-space)' }}>
      <button onClick={onClose} aria-label="Close" style={{ position: 'absolute', top: 'calc(12px + env(safe-area-inset-top,0px))', left: 12, color: '#fff', padding: 12 }}><XIco/></button>
      {torch !== null && (
        <button className="btn btn-sm" aria-pressed={torch} onClick={toggleTorch}
          style={{ position: 'absolute', top: 'calc(16px + env(safe-area-inset-top,0px))', right: 16, background: torch ? '#fff' : 'rgba(255,255,255,.18)', color: torch ? '#111' : '#fff' }}>
          {torch ? 'Light on' : 'Light'}
        </button>
      )}
      <h1 style={{ fontSize: 18, fontWeight: 700 }}>Scan a barcode</h1>
      {cameraError ? <p style={{ maxWidth: 320, textAlign: 'center', fontSize: 15, padding: 16, background: 'rgba(255,255,255,.12)', borderRadius: 12 }}>{cameraError}</p> : (
        <div style={{ position: 'relative', width: 'min(300px, 80vw)', aspectRatio: 1 }}>
          <video ref={video} playsInline muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12, background: '#1c1c1c' }}/>
          <div className={`viewfinder${step === 'looking' ? ' vf-detected' : ''}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
            <div className="vf-corner tl"/><div className="vf-corner tr"/><div className="vf-corner bl"/><div className="vf-corner br"/>
            {step === 'camera' && <div className="scan-line"/>}
          </div>
        </div>
      )}
      <div aria-live="polite" style={{ textAlign: 'center', fontSize: 15, minHeight: 46, maxWidth: 320 }}>
        {step === 'looking' ? <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}><Spinner/> Got it. Looking up {code}…</span>
          : cameraError ? '' : slow ? 'Having trouble? Move a little further away, or type the number under the barcode.' : 'Point your camera at the barcode. Any angle works.'}
      </div>
      {step === 'camera' && <>
        <form onSubmit={submitTyped} style={{ display: 'flex', gap: 8, width: '100%', maxWidth: 320 }}>
          <input inputMode="numeric" autoComplete="off" aria-label="Barcode number" placeholder="Or type the number" value={typed}
            onChange={e => setTyped(e.target.value.replace(/\D/g, '').slice(0, 14))}/>
          <button className="btn btn-primary" disabled={!isValidBarcode(typed)}>Go</button>
        </form>
        <button className="btn btn-sm" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }} onClick={() => nav.replaceTop({ type: 'receipt' })}>Scan a receipt instead</button>
      </>}
    </Overlay>
  );
}

function AddProduct({ code, onClose, z }) {
  const nav = useNav();
  const showToast = useToast();
  const [form, setForm] = useState({ name: '', brand: '', store: '', category: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = key => ({ value: form[key], onChange: e => setForm(f => ({ ...f, [key]: e.target.value })) });

  async function save(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const product = await run(supabase.from('products').insert({
        barcode: code || null, name: form.name.trim(), brand: form.brand.trim() || null, category: form.category || null,
        supermarket: form.store || null, stores: form.store ? [form.store] : [],
      }).select(PRODUCT_COLS).single());
      clearSearchCache();
      showToast('Added. Thanks!');
      nav.replaceTop({ type: 'product', id: product.id, product });
    } catch (err) { setError(friendlyError(err, 'Couldn’t save that. Please try again.')); setBusy(false); }
  }

  return (
    <Overlay z={z} modal={false} label="Add a product" onClose={onClose} style={{ background: 'var(--bg)', justifyContent: 'flex-start', overflowY: 'auto', padding: '24px 24px var(--nav-space)' }}>
      <div style={{ width: '100%', maxWidth: 480 }}>
        <button className="icon-btn" onClick={onClose} aria-label="Back" style={{ marginLeft: -10, marginBottom: 8 }}><BackIco/></button>
        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>Add a product</h1>
        <p className="muted" style={{ marginBottom: 20, fontSize: 14 }}>Barcode {code}. Copy the name from the front of the pack.</p>
        <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input required minLength={2} maxLength={160} placeholder="Product name" aria-label="Product name" {...field('name')}/>
          <input maxLength={80} placeholder="Brand" aria-label="Brand" {...field('brand')}/>
          <select aria-label="Supermarket" {...field('store')}>
            <option value="">Supermarket (optional)</option>
            {SUPERMARKETS.map(s => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Aisle" {...field('category')}>
            <option value="">Aisle (we’ll guess if you skip it)</option>
            {CATEGORIES.map(c => <option key={c.name}>{c.name}</option>)}
          </select>
          {error && <p className="error-note" role="alert">{error}</p>}
          <button className="btn btn-primary btn-full" style={{ height: 48 }} disabled={busy}>{busy ? 'Saving…' : 'Add product'}</button>
        </form>
      </div>
    </Overlay>
  );
}
