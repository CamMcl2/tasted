import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, run, friendlyError } from './supabase.js';

const COLS = 'id,product_id,custom_name,is_favourite,is_checked,quantity,on_list,created_at,'
  + 'product:products(id,barcode,name,brand,category,image_url,supermarket,stores,score,avg_taste,avg_value,avg_quality,review_count,avg_price)';
const GUEST = 'tasted.list.guest';
const keyFor = uid => (uid ? `tasted.list.${uid}` : GUEST);

function read(key) {
  try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : []; } catch { return []; }
}
function write(key, items) {
  try { localStorage.setItem(key, JSON.stringify(items)); } catch { /* storage full or blocked */ }
}
export const itemName = i => i.product?.name || i.custom_name || 'Item';
const rowFor = i => ({
  id: i.id, product_id: i.product_id, custom_name: i.custom_name, is_favourite: i.is_favourite,
  is_checked: i.is_checked, quantity: i.quantity, on_list: i.on_list,
});

// The list lives in the account when signed in, and on the phone when not. A copy is always kept on
// the phone so it still opens in a shop with no signal.
export function useShoppingList(user, showToast) {
  const uid = user?.id || null;
  const [items, setItems] = useState(() => read(keyFor(uid)));
  const latest = useRef(items);
  const owner = useRef(uid);

  const set = useCallback(next => {
    latest.current = next;
    setItems(next);
    write(keyFor(owner.current), next);
  }, []);

  useEffect(() => {
    owner.current = uid;
    latest.current = read(keyFor(uid));
    setItems(latest.current);
    if (!uid) return;
    let live = true;
    (async () => {
      try {
        // Bring over anything added before signing in.
        const guest = read(GUEST);
        if (guest.length) {
          const { error } = await supabase.from('shopping_list')
            .upsert(guest.map(rowFor), { onConflict: 'user_id,product_id', ignoreDuplicates: true });
          if (!error) localStorage.removeItem(GUEST);
        }
        const rows = await run(supabase.from('shopping_list').select(COLS).order('created_at', { ascending: false }));
        if (live) set(rows);
      } catch { /* offline: carry on with the copy on this phone */ }
    })();
    return () => { live = false; };
  }, [uid, set]);

  // Show the change straight away, save it, and put it back if saving fails.
  const change = useCallback(async (next, save) => {
    const before = latest.current;
    const savedFor = owner.current;
    set(next(before));
    if (!savedFor) return;
    try { await run(save()); } catch (err) {
      if (owner.current === savedFor) set(before);
      showToast(friendlyError(err, 'Couldn’t save that. Please try again.'));
    }
  }, [set, showToast]);

  return useMemo(() => {
    const table = () => supabase.from('shopping_list');
    const patch = (ids, fields) => change(
      list => list.map(i => (ids.includes(i.id) ? { ...i, ...fields } : i)),
      () => table().update(fields).in('id', ids));
    const remove = ids => change(list => list.filter(i => !ids.includes(i.id)), () => table().delete().in('id', ids));
    const insert = fields => {
      const item = {
        id: crypto.randomUUID(), product_id: null, custom_name: null, product: null, is_favourite: false,
        is_checked: false, quantity: 1, on_list: true, created_at: new Date().toISOString(), ...fields,
      };
      return change(list => [item, ...list], () => table().insert(rowFor(item)));
    };
    // Regulars stay saved when they come off the list; everything else goes.
    const takeOff = targets => {
      const keep = targets.filter(i => i.is_favourite).map(i => i.id);
      const drop = targets.filter(i => !i.is_favourite).map(i => i.id);
      if (keep.length) patch(keep, { on_list: false, is_checked: false, quantity: 1 });
      if (drop.length) remove(drop);
    };
    return {
      items,
      isInList: id => items.some(i => i.product_id === id && i.on_list),
      addProduct: product => {
        const existing = latest.current.find(i => i.product_id === product.id);
        if (existing) return patch([existing.id], { on_list: true, is_checked: false });
        return insert({ product_id: product.id, product });
      },
      addText: text => {
        const name = text.trim().slice(0, 120);
        const existing = latest.current.find(i => i.custom_name?.toLowerCase() === name.toLowerCase());
        if (existing) return patch([existing.id], { on_list: true, is_checked: false });
        return insert({ custom_name: name });
      },
      putBack: item => patch([item.id], { on_list: true, is_checked: false }),
      removeProduct: id => takeOff(latest.current.filter(i => i.product_id === id)),
      removeItem: item => takeOff([item]),
      toggleCheck: item => patch([item.id], { is_checked: !item.is_checked }),
      toggleRegular: item => (item.is_favourite && !item.on_list ? remove([item.id]) : patch([item.id], { is_favourite: !item.is_favourite })),
      setQuantity: (item, n) => patch([item.id], { quantity: Math.min(99, Math.max(1, n)) }),
      clearChecked: () => takeOff(latest.current.filter(i => i.is_checked && i.on_list)),
    };
  }, [items, change]);
}
