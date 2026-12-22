// Scan a till receipt: read the text on the phone (Tesseract OCR, served from /ocr), pull out the
// product lines, and match each one to a product so it can be reviewed.
import { useState, useRef } from 'react';
import { detectStore, parseReceipt, searchTermsFor } from '../lib/receipt.js';
import { searchProducts, cleanSearch } from '../lib/products.js';
import { BackIco, ProductImage, Overlay } from '../ui.jsx';

// Shrink and boost contrast before OCR: faint thermal print reads much better.
async function prepareImage(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d');
  ctx.filter = 'grayscale(1) contrast(1.6) brightness(1.05)';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

let workerPromise = null;
async function getWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker }) =>
      createWorker('eng', 1, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/core',
        langPath: '/ocr/lang',
        logger: m => onProgress?.(m),
      }));
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

const lookup = (q, store) => searchProducts({ q: cleanSearch(q), store });

export default function ReceiptScan({ onClose, onProduct, z }) {
  const [stage, setStage] = useState('pick');      // pick | reading | results | error
  const [progress, setProgress] = useState(0);
  const [store, setStore] = useState('');
  const [rows, setRows] = useState([]);              // { line, price, matches: [], pick: 0 }
  const fileRef = useRef(null);

  async function handleFile(file) {
    if (!file) return;
    setStage('reading'); setProgress(0);
    try {
      const canvas = await prepareImage(file);
      const worker = await getWorker(m => {
        if (m.status === 'recognizing text') setProgress(Math.round(m.progress * 100));
      });
      const { data } = await worker.recognize(canvas);
      const text = data.text || '';
      const shop = detectStore(text);
      const items = parseReceipt(text).slice(0, 40);
      setStore(shop);
      if (!items.length) { setStage('error'); return; }
      setRows(items.map(i => ({ ...i, matches: null, pick: 0 })));
      setStage('results');
      // Match each line. Own-label lines ("TESCO SS MILK") and loose fruit & veg look in that
      // supermarket's range first; branded lines ("HEINZ BEANS") search everything.
      const shopRx = shop ? new RegExp(shop.replace(/[^a-z]/gi, '.?'), 'i') : null;
      items.forEach(async (it, idx) => {
        const q = searchTermsFor(it.line, shop);
        let matches = [];
        const merge = (first, rest) => [...first, ...rest.filter(m => !first.some(x => x.id === m.id))];
        try {
          if (q.length >= 3) {
            if (shopRx && shopRx.test(it.line)) {
              matches = merge(await lookup(q, shop), await lookup(q, ''));
            } else {
              matches = await lookup(q, '');
              if (shop && matches[0]?.is_fresh) matches = merge(await lookup(q, shop), matches);
            }
          }
        } catch { /* leave unmatched */ }
        setRows(prev => prev.map((r, i) => i === idx ? { ...r, matches: matches.slice(0, 4) } : r));
      });
    } catch {
      setStage('error');
    }
  }

  return (
    <Overlay z={z} label="Scan a receipt" onClose={onClose}
      style={{ background: 'var(--bg)', justifyContent: 'flex-start', overflowY: 'auto', padding: 0, gap: 0 }}>
      <div className="screen-head" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={onClose} aria-label="Back" style={{ color: 'var(--text)', display: 'flex', padding: 4 }}>
          <BackIco/>
        </button>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 800 }}>Scan a receipt</h2>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>Pick what you bought, then rate it</div>
        </div>
      </div>

      <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={e => { handleFile(e.target.files?.[0]); e.target.value = ''; }}/>

      <div style={{ width: '100%', maxWidth: 640, padding: 16 }}>
        {stage === 'pick' && (
          <div className="empty" style={{ paddingTop: 24 }}>
            <svg width="72" height="72" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="31" fill="var(--accent-light)"/>
              <path d="M20 12h24v40l-4-3-4 3-4-3-4 3-4-3-4 3z" fill="#fff" stroke="#3a3226" strokeWidth="2.6" strokeLinejoin="round"/>
              <path d="M25 22h14M25 29h14M25 36h9" stroke="#3a3226" strokeWidth="2.6" strokeLinecap="round"/>
            </svg>
            <div style={{ fontWeight: 700, margin: '14px 0 6px', color: 'var(--text)' }}>Photograph your till receipt</div>
            <div style={{ fontSize: 14, marginBottom: 20 }}>Lay it flat in good light, and fit the whole list of items in the photo. The reading happens on your phone.</div>
            <button className="btn btn-primary" style={{ height: 48, padding: '0 24px' }} onClick={() => fileRef.current?.click()}>Take or choose a photo</button>
          </div>
        )}

        {stage === 'reading' && (
          <div className="empty" style={{ paddingTop: 40 }}>
            <span className="mini-spinner" style={{ width: 32, height: 32, borderWidth: 3 }}/>
            <div style={{ fontWeight: 700, margin: '16px 0 4px', color: 'var(--text)' }}>Reading your receipt…</div>
            <div style={{ fontSize: 14 }}>{progress > 0 ? `${progress}%` : 'Getting ready (the first time takes a few seconds)'}</div>
          </div>
        )}

        {stage === 'error' && (
          <div className="empty" style={{ paddingTop: 24 }}>
            <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--text)' }}>Couldn't find any items</div>
            <div style={{ fontSize: 14, marginBottom: 20 }}>Try again with the receipt flat, in good light, and filling the photo.</div>
            <button className="btn btn-primary" onClick={() => fileRef.current?.click()}>Try another photo</button>
          </div>
        )}

        {stage === 'results' && (
          <>
            <div style={{ fontSize: 14, color: 'var(--muted)', marginBottom: 12 }}>
              Found {rows.length} item{rows.length === 1 ? '' : 's'}{store ? ` from ${store}` : ''}. Tap the right match to rate it.
            </div>
            {rows.map((r, i) => (
              <div key={i} className="card" style={{ padding: 12, marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)', fontFamily: 'ui-monospace, Menlo, monospace', marginBottom: 8 }}>
                  <span>{r.line.toUpperCase()}</span><span>£{r.price.toFixed(2)}</span>
                </div>
                {r.matches === null ? (
                  <div className="skeleton" style={{ height: 44, borderRadius: 8 }}/>
                ) : r.matches.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>No match found. Search for it or scan its barcode instead.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {r.matches.slice(0, r.open ? 4 : 1).map(p => (
                      <button key={p.id} className="dropdown-row" style={{ border: '1px solid var(--border)', borderRadius: 10 }}
                        onClick={() => onProduct({ ...p, _receipt: { store, price: r.price } })}>
                        <div style={{ width: 40, height: 40, borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}><ProductImage product={p} emojiSize={18}/></div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.brand}</div>
                        </div>
                        <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 13 }}>Rate</span>
                      </button>
                    ))}
                    {!r.open && r.matches.length > 1 && (
                      <button className="link-btn" style={{ textAlign: 'left', fontSize: 13 }}
                        onClick={() => setRows(prev => prev.map((x, j) => j === i ? { ...x, open: true } : x))}>
                        Not this? See {r.matches.length - 1} more
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
            <button className="btn btn-secondary btn-full" style={{ height: 44, marginTop: 8 }} onClick={() => fileRef.current?.click()}>Scan another receipt</button>
          </>
        )}
      </div>
    </Overlay>
  );
}
