import { useRef, useState } from 'react';
import { CompareIco, HomeIco, ListIco, ScanIco, SearchIco } from './ui.jsx';

const ITEMS = [
  { id: 'home', label: 'Home', Ico: HomeIco },
  { id: 'search', label: 'Search', Ico: SearchIco },
  { id: 'scan', label: 'Scan', Ico: ScanIco },
  { id: 'compare', label: 'Compare', Ico: CompareIco },
  { id: 'list', label: 'List', Ico: ListIco },
];
const LAST = ITEMS.length - 1;
const clamp = n => Math.min(LAST, Math.max(0, n));

// The floating bar. Tap an item, or hold and slide across to pick one.
// The highlight is a window onto a second, coloured copy of the items that slides the opposite way,
// so whatever is under it lights up, even halfway between two.
export function Dock({ current, onPick, overCamera }) {
  const bar = useRef(null);
  const press = useRef(null);
  const handled = useRef(0);
  const [held, setHeld] = useState(null);       // where the highlight is while a finger is down
  const [sliding, setSliding] = useState(false);
  const at = held ?? Math.max(0, ITEMS.findIndex(i => i.id === current));

  const spot = e => {
    const box = bar.current.getBoundingClientRect();
    return clamp(((e.clientX - box.left) / box.width) * ITEMS.length - 0.5);
  };
  function down(e) {
    if (e.button) return;
    bar.current.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, moved: false };
    setHeld(Math.round(spot(e)));
  }
  function move(e) {
    if (!press.current) return;
    if (!press.current.moved && Math.abs(e.clientX - press.current.x) < 6) return;
    press.current.moved = true;
    setSliding(true);
    setHeld(spot(e));
  }
  function end(e) {
    if (!press.current) return;
    press.current = null;
    setHeld(null); setSliding(false);
    if (e.type === 'pointercancel') return;
    handled.current = Date.now();
    onPick(ITEMS[Math.round(spot(e))].id);
  }
  // Keyboards and screen readers send a click without the touch before it.
  const click = id => { if (Date.now() - handled.current > 500) onPick(id); };

  return (
    <nav className={`dock${overCamera ? ' over-camera' : ''}`} aria-label="Main">
      <div ref={bar} className={`dock-bar${held !== null ? ' held' : ''}${sliding ? ' sliding' : ''}`} style={{ '--at': at }}
        onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        {ITEMS.map(({ id, label, Ico }) => (
          <button key={id} className="dock-item" aria-current={current === id ? 'page' : undefined} onClick={() => click(id)}><Ico/>{label}</button>
        ))}
        <div className="dock-lens" aria-hidden="true">
          <div className="dock-lit">{ITEMS.map(({ id, label, Ico }) => <span key={id} className="dock-item"><Ico a/>{label}</span>)}</div>
        </div>
      </div>
    </nav>
  );
}
