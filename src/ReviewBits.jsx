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
