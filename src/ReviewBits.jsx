import React from 'react';
import { ATTRIBUTES, attributeValueLabel, attributeVerdict } from './catalog.js';

// Colour for an overall score out of 5.
export function scoreColour(v) {
  if (!v) return 'var(--muted)';
  if (v >= 4) return 'var(--success)';
  if (v >= 3) return 'var(--amber)';
  return 'var(--danger)';
}

export function ScoreBadge({ value, size = 'md' }) {
  const has = value && value > 0;
  const dims = size === 'lg' ? { w: 64, f: 26 } : size === 'sm' ? { w: 36, f: 14 } : { w: 44, f: 17 };
  return (
    <div className="score-badge" style={{ width: dims.w, height: dims.w, fontSize: dims.f,
      background: has ? scoreColour(value) : 'var(--surface2)', color: has ? '#fff' : 'var(--muted)' }}>
      {has ? value.toFixed(1) : '–'}
    </div>
  );
}

// One "just about right" slider. value: null (N/A) or -2..2.
export function AttributeSlider({ attrKey, value, onChange, onRemove }) {
  const a = ATTRIBUTES[attrKey];
  if (!a) return null;
  const active = value !== null && value !== undefined;
  return (
    <div className={`jar${active ? ' jar-active' : ''}`}>
      <div className="jar-head">
        <span className="jar-label">{a.label}</span>
        <span className={`jar-value${active && value === 0 ? ' jar-good' : ''}`}>
          {active ? attributeValueLabel(attrKey, value) : 'Not rated'}
        </span>
        {active
          ? <button type="button" className="jar-na" onClick={() => onChange(null)}>N/A</button>
          : onRemove && <button type="button" className="jar-na" onClick={onRemove}>Remove</button>}
      </div>
      <div className="jar-track-wrap" onPointerDown={() => { if (!active) onChange(0); }}>
        <input type="range" min={-2} max={2} step={1}
          value={active ? value : 0}
          aria-label={`${a.label}: ${active ? attributeValueLabel(attrKey, value) : 'not rated'}`}
          onChange={e => onChange(Number(e.target.value))}
          onFocus={() => { if (!active) onChange(0); }}
          className="jar-range"/>
        <div className="jar-ticks">{[-2, -1, 0, 1, 2].map(i => <span key={i} className={i === 0 ? 'mid' : ''}/>)}</div>
      </div>
      <div className="jar-ends">
        <span>{a.lo[1]}</span><span>Just right</span><span>{a.hi[0]}</span>
      </div>
    </div>
  );
}

// Aggregated taste profile for the product page.
export function TasteProfile({ stats }) {
  const keys = Object.keys(stats || {}).filter(k => ATTRIBUTES[k] && stats[k]?.n > 0)
    .sort((a, b) => stats[b].n - stats[a].n);
  if (!keys.length) return null;
  return (
    <div className="taste-profile">
      {keys.map(k => {
        const s = stats[k];
        const dist = s.dist || [0, 0, 0, 0, 0];
        const verdict = attributeVerdict(k, s);
        // marker position from avg (-2..2) -> 0..100%
        const pos = ((Math.max(-2, Math.min(2, Number(s.avg) || 0)) + 2) / 4) * 100;
        return (
          <div key={k} className="tp-row">
            <div className="tp-head">
              <span className="tp-label">{ATTRIBUTES[k].label}</span>
              <span className={`tp-verdict ${verdict?.tone || ''}`}>{verdict?.text}
                <span style={{ color: 'var(--muted)', fontWeight: 400 }}> · {s.n} rating{s.n === 1 ? '' : 's'}</span></span>
            </div>
            <div className="tp-bar" title={`${s.n} rating${s.n === 1 ? '' : 's'}`}>
              {dist.map((c, i) => (
                <span key={i} className={`tp-seg seg${i}`} style={{ opacity: s.n ? 0.25 + 0.75 * (c / s.n) : 0.25 }}/>
              ))}
              <span className="tp-marker" style={{ left: `${pos}%` }}/>
            </div>
            <div className="tp-ends"><span>{ATTRIBUTES[k].lo[1]}</span><span>{ATTRIBUTES[k].hi[0]}</span></div>
          </div>
        );
      })}
    </div>
  );
}

// Small chips summarising one review's slider answers (only the ones that aren't "just right").
export function ReviewAttributeChips({ attributes }) {
  const entries = Object.entries(attributes || {}).filter(([k, v]) => ATTRIBUTES[k] && typeof v === 'number');
  if (!entries.length) return null;
  const off = entries.filter(([, v]) => v !== 0);
  const right = entries.filter(([, v]) => v === 0).map(([k]) => ATTRIBUTES[k].label.toLowerCase());
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
      {off.map(([k, v]) => (
        <span key={k} className="badge badge-amber">{attributeValueLabel(k, v)}</span>
      ))}
      {right.length > 0 && (
        <span className="badge badge-success">Just right: {right.join(', ')}</span>
      )}
    </div>
  );
}

export const REVIEW_CSS = `
.score-badge{display:inline-flex;align-items:center;justify-content:center;border-radius:14px;font-weight:800;letter-spacing:-.5px;flex-shrink:0}
.jar{padding:12px 14px;border:1.5px solid var(--border);border-radius:var(--radius);background:var(--surface);transition:border-color var(--tr)}
.jar-active{border-color:var(--accent)}
.jar-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.jar-label{font-weight:700;font-size:14px}
.jar-value{flex:1;font-size:13px;color:var(--muted);text-align:right}
.jar-active .jar-value{color:#a06010;font-weight:600}
.jar-value.jar-good{color:var(--success)!important}
.jar-na{font-size:12px;color:var(--muted);padding:3px 8px;border-radius:9999px;background:var(--surface2)}
.jar-track-wrap{position:relative;padding:8px 0}
.jar-range{-webkit-appearance:none;appearance:none;width:100%;height:6px;padding:0;border:none;border-radius:3px;
  background:linear-gradient(90deg,#f6c56b,#9ad3a6 40%,#9ad3a6 60%,#f6c56b);position:relative;z-index:2}
.jar:not(.jar-active) .jar-range{background:var(--surface2);filter:grayscale(1)}
.jar-range::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid var(--accent);box-shadow:var(--shadow-md);cursor:pointer}
.jar-range::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid var(--accent);box-shadow:var(--shadow-md);cursor:pointer}
.jar:not(.jar-active) .jar-range::-webkit-slider-thumb{border-color:var(--border);opacity:.6}
.jar:not(.jar-active) .jar-range::-moz-range-thumb{border-color:var(--border);opacity:.6}
.jar-ticks{position:absolute;left:13px;right:13px;top:50%;display:flex;justify-content:space-between;pointer-events:none;transform:translateY(-50%);z-index:1}
.jar-ticks span{width:2px;height:12px;background:var(--border);border-radius:1px}
.jar-ticks span.mid{background:var(--success);height:16px}
.jar-ends{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:2px}
.jar-ends span{flex:1}.jar-ends span:nth-child(2){text-align:center}.jar-ends span:last-child{text-align:right}
.taste-profile{display:flex;flex-direction:column;gap:14px}
.tp-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;gap:8px}
.tp-label{font-weight:600;font-size:14px}
.tp-verdict{font-size:12px;color:var(--muted)}
.tp-verdict.good{color:var(--success);font-weight:600}
.tp-verdict.warn{color:#a06010;font-weight:600}
.tp-bar{position:relative;display:flex;gap:3px;height:10px}
.tp-seg{flex:1;border-radius:3px}
.tp-seg.seg0,.tp-seg.seg4{background:#e0803a}
.tp-seg.seg1,.tp-seg.seg3{background:#f5b955}
.tp-seg.seg2{background:var(--success)}
.tp-marker{position:absolute;top:-4px;width:4px;height:18px;margin-left:-2px;border-radius:2px;background:var(--text);box-shadow:0 0 0 2px var(--surface)}
.tp-ends{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:4px}
.pill-toggle{display:flex;gap:8px}
.pill-toggle button{flex:1;padding:12px;border-radius:var(--radius);border:1.5px solid var(--border);background:var(--surface);font-weight:600;font-size:15px;color:var(--text);transition:all var(--tr)}
.pill-toggle button.on-yes{background:#e6f4ea;border-color:var(--success);color:var(--success)}
.pill-toggle button.on-no{background:#fdecec;border-color:var(--danger);color:var(--danger)}
.field-label{font-size:13px;font-weight:600;color:var(--muted);margin-bottom:8px;text-transform:uppercase;letter-spacing:.04em}
.aisle-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:0 16px 8px}
.aisle{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px;border-radius:var(--radius);background:var(--surface);box-shadow:var(--shadow);font-size:11px;font-weight:600;color:var(--text);text-align:center;line-height:1.2}
.aisle span:first-child{font-size:24px}
.stat-row{display:flex;gap:8px;margin-bottom:16px}
.stat{flex:1;background:var(--surface2);border-radius:var(--radius);padding:10px 12px}
.stat b{display:block;font-size:18px}
.stat span{font-size:12px;color:var(--muted)}
`;
