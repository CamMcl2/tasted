import { useMemo, useState } from 'react';
import { CATEGORIES } from '../catalog.js';
import { CategoryIcon } from '../CategoryIcon.jsx';
import { scoreColour } from '../ReviewBits.jsx';
import { plural, productScore } from '../lib/format.js';
import { itemName } from '../lib/shoppingList.js';
import { useAuth, useList, useNav, useToast } from '../contexts.js';
import { CheckIco, Empty, PlusIco, RepeatIco, Spinner, XIco } from '../ui.jsx';
import { useProductSearch } from './Compare.jsx';

const AISLE_ORDER = Object.fromEntries(CATEGORIES.map((c, i) => [c.name, i]));

export default function ShoppingListScreen() {
  const { user } = useAuth();
  const nav = useNav();
  const showToast = useToast();
  const list = useList();
  const [tab, setTab] = useState('list');       // list | regulars
  const [text, setText] = useState('');
  const { results, searching } = useProductSearch(text, 6);

  const onList = list.items.filter(i => i.on_list);
  const todo = onList.filter(i => !i.is_checked);
  const done = onList.filter(i => i.is_checked);
  const regulars = list.items.filter(i => i.is_favourite);

  // Grouped by aisle, so you walk the shop once.
  const aisles = useMemo(() => {
    const groups = new Map();
    for (const i of todo) {
      const aisle = i.product?.category || 'Other';
      if (!groups.has(aisle)) groups.set(aisle, []);
      groups.get(aisle).push(i);
    }
    return [...groups].sort((a, b) => (AISLE_ORDER[a[0]] ?? 99) - (AISLE_ORDER[b[0]] ?? 99));
  }, [list.items]);    // eslint-disable-line react-hooks/exhaustive-deps

  function added(name) { setText(''); showToast(`${name} added`); }
  function addText(e) {
    e?.preventDefault();
    const name = text.trim();
    if (!name) return;
    list.addText(name); added(name);
  }

  const row = item => (
    <div key={item.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 8px 8px 12px', marginBottom: 8 }}>
      <button onClick={() => list.toggleCheck(item)} role="checkbox" aria-checked={item.is_checked} aria-label={`Got ${itemName(item)}`}
        style={{ padding: 8, margin: -8, flexShrink: 0 }}>
        <span style={{ width: 26, height: 26, borderRadius: '50%', border: `2px solid ${item.is_checked ? 'var(--success)' : 'var(--muted)'}`,
          background: item.is_checked ? 'var(--success)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
          {item.is_checked && <CheckIco/>}
        </span>
      </button>
      <CategoryIcon category={item.product?.category} size={32}/>
      <div style={{ flex: 1, minWidth: 0 }}>
        <button disabled={!item.product} onClick={() => nav.openProduct(item.product)} style={{ display: 'block', width: '100%', textAlign: 'left', color: 'inherit', cursor: item.product ? 'pointer' : 'default' }}>
          <div className="clamp2" style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.3, textDecoration: item.is_checked ? 'line-through' : 'none', color: item.is_checked ? 'var(--muted)' : 'var(--text)' }}>{itemName(item)}</div>
          {item.product?.brand && <div className="muted ellipsis" style={{ fontSize: 12 }}>{item.product.brand}</div>}
        </button>
        {!item.is_checked && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
            <div className="qty">
              <button aria-label={`Fewer ${itemName(item)}`} disabled={item.quantity <= 1} style={{ opacity: item.quantity <= 1 ? 0.35 : 1 }} onClick={() => list.setQuantity(item, item.quantity - 1)}>−</button>
              <span>{item.quantity}</span>
              <button aria-label={`More ${itemName(item)}`} onClick={() => list.setQuantity(item, item.quantity + 1)}>+</button>
            </div>
            {item.product?.review_count > 0 && <span className="muted" style={{ fontSize: 12 }}>Rated <b style={{ color: scoreColour(productScore(item.product)) }}>{productScore(item.product).toFixed(1)}</b></span>}
          </div>
        )}
      </div>
      <button className="icon-btn" style={{ width: 32, color: item.is_favourite ? 'var(--accent)' : 'var(--muted)' }} aria-pressed={item.is_favourite}
        aria-label={`Buy ${itemName(item)} regularly`} title="Something you buy regularly" onClick={() => { list.toggleRegular(item); showToast(item.is_favourite ? 'Removed from regulars' : 'Saved to regulars'); }}><RepeatIco f={item.is_favourite}/></button>
      <button className="icon-btn" style={{ width: 32 }} aria-label={`Remove ${itemName(item)}`} onClick={() => list.removeItem(item)}><XIco/></button>
    </div>
  );

  return (
    <div className="screen">
      <div className="screen-head">
        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 12 }}>Shopping list</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          {[['list', todo.length ? `To buy (${todo.length})` : 'To buy'], ['regulars', regulars.length ? `Regulars (${regulars.length})` : 'Regulars']].map(([v, l]) => (
            <button key={v} className={`chip${tab === v ? ' active' : ''}`} aria-pressed={tab === v} onClick={() => setTab(v)}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{ padding: 16 }}>
        {tab === 'list' ? <>
          <form onSubmit={addText} style={{ position: 'relative', marginBottom: 8, display: 'flex', gap: 8 }}>
            <input placeholder="Add milk, bread, anything…" aria-label="Add an item" enterKeyHint="done" autoComplete="off" value={text} maxLength={120}
              onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setText(''); }}/>
            <button className="btn btn-primary" aria-label="Add" style={{ flexShrink: 0 }}><PlusIco/></button>
            {text.trim().length >= 2 && (
              <div className="dropdown" style={{ left: 0, right: 0, marginTop: 4 }}>
                <button type="button" className="dropdown-row" onClick={() => addText()} style={{ background: 'var(--accent-light)', color: 'var(--accent)', fontWeight: 600, fontSize: 14 }}>
                  <PlusIco/> Just “{text.trim()}”
                </button>
                {results.map(p => (
                  <button type="button" key={p.id} className="dropdown-row" onClick={() => { list.addProduct(p); added(p.name); }}>
                    <CategoryIcon category={p.category} size={29}/>
                    <div style={{ minWidth: 0 }}>
                      <div className="ellipsis" style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                      <div className="muted" style={{ fontSize: 12 }}>{p.brand}</div>
                    </div>
                  </button>
                ))}
                {searching && !results.length && <div className="muted" style={{ padding: 12, fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}><Spinner/> Looking for products…</div>}
              </div>
            )}
          </form>

          {!onList.length && <Empty title="Your list is empty">Type anything above, or tap “Add to list” on a product.</Empty>}
          {aisles.map(([aisle, items]) => (
            <section key={aisle}><h2 className="aisle-label">{aisle}</h2>{items.map(row)}</section>
          ))}
          {done.length > 0 && (
            <section>
              <h2 className="aisle-label">In the trolley</h2>
              {done.map(row)}
              <button className="btn btn-secondary btn-full" style={{ marginTop: 8 }} onClick={() => { list.clearChecked(); showToast('List tidied'); }}>
                Clear {plural(done.length, 'ticked item')}
              </button>
            </section>
          )}
          {!user && onList.length > 0 && (
            <p className="note" style={{ marginTop: 16 }}>
              This list is only saved on this phone. <button className="text-link" onClick={() => nav.open({ type: 'auth', reason: 'Sign in to keep your list on every device.' })}>Sign in</button> to keep it.
            </p>
          )}
        </> : !regulars.length ? (
          <Empty title="No regulars yet">Tap the repeat arrows on anything you buy often. Next time, add it back from here in one tap.</Empty>
        ) : regulars.map(item => (
          <div key={item.id} className="card" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, marginBottom: 8 }}>
            <CategoryIcon category={item.product?.category} size={34}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="clamp2" style={{ fontWeight: 600, fontSize: 14, lineHeight: 1.3 }}>{itemName(item)}</div>
              {item.product?.brand && <div className="muted ellipsis" style={{ fontSize: 12 }}>{item.product.brand}</div>}
            </div>
            {item.on_list ? <span className="badge badge-success">On your list</span>
              : <button className="btn btn-primary btn-sm" onClick={() => { list.putBack(item); showToast(`${itemName(item)} added`); }}>Add</button>}
            <button className="icon-btn" style={{ width: 32 }} aria-label={`Remove ${itemName(item)} from regulars`} onClick={() => list.toggleRegular(item)}><XIco/></button>
          </div>
        ))}
      </div>
    </div>
  );
}
