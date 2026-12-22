import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

// Navigation tied to the browser history, so the phone's back button closes the top screen instead of
// leaving the app, and products and profiles have links that can be shared.
//   { tab, params, layers } - layers are the sheets and full-screen views stacked over the tab.
const TABS = ['home', 'search', 'compare', 'list'];

export function fromUrl(search = window.location.search, path = globalThis.location?.pathname) {
  const q = new URLSearchParams(search);
  const uuid = v => (/^[0-9a-f-]{36}$/i.test(v || '') ? v : null);
  const layers = [];
  if (path === '/privacy') layers.push({ type: 'privacy' });
  else if (uuid(q.get('p'))) layers.push({ type: 'product', id: q.get('p') });
  else if (uuid(q.get('u'))) layers.push({ type: 'profile', userId: q.get('u') });
  return { tab: TABS.includes(q.get('tab')) ? q.get('tab') : 'home', params: {}, layers };
}

export function toUrl({ tab, layers }) {
  const shareable = [...layers].reverse().find(l => ['product', 'profile', 'privacy'].includes(l.type));
  if (shareable?.type === 'privacy') return '/privacy';
  if (shareable?.type === 'product') return `/?p=${shareable.id}`;
  if (shareable?.type === 'profile') return `/?u=${shareable.userId}`;
  return tab === 'home' ? '/' : `/?tab=${tab}`;
}

export function useNavigation() {
  const [view, setView] = useState(fromUrl);
  const views = useRef(new Map());        // history entry id -> view
  const current = useRef(view);
  const pushed = useRef(false);           // is there one of our own entries to go back to?

  const commit = useCallback((next, how) => {
    const id = how === 'push' ? crypto.randomUUID() : (window.history.state?.id || crypto.randomUUID());
    const canGoBack = how === 'push' ? true : pushed.current;
    views.current.set(id, { view: next, canGoBack });
    pushed.current = canGoBack;
    current.current = next;
    window.history[how === 'push' ? 'pushState' : 'replaceState']({ id }, '', toUrl(next));
    setView(next);
  }, []);

  useEffect(() => {
    // Keep a password-reset or sign-in token in the address until supabase-js has read it.
    if (!window.location.hash && !/[?&]code=/.test(window.location.search)) commit(current.current, 'replace');
    const onPop = e => {
      const entry = views.current.get(e.state?.id);
      const next = entry?.view || fromUrl();
      pushed.current = entry?.canGoBack || false;
      current.current = next;
      setView(next);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [commit]);

  return useMemo(() => {
    const open = layer => commit({ ...current.current, layers: [...current.current.layers, layer] }, 'push');
    const replaceTop = layer => commit({ ...current.current, layers: [...current.current.layers.slice(0, -1), layer] }, 'replace');
    const close = () => {
      if (!current.current.layers.length) return;
      if (pushed.current) window.history.back();
      else commit({ ...current.current, layers: current.current.layers.slice(0, -1) }, 'replace');
    };
    const goTab = (tab, params = {}) => {
      const now = current.current;
      // Home is the way out: other tabs sit one step above it. The scanner counts as a tab here.
      const sideways = now.layers.length ? now.layers.length === 1 && now.layers[0].type === 'scan' : now.tab !== 'home';
      commit({ tab, params, layers: [] }, sideways ? 'replace' : 'push');
    };
    return {
      view, open, replaceTop, close, goTab,
      openProduct: product => open({ type: 'product', id: product.id, product }),
      openProfile: userId => open({ type: 'profile', userId }),
    };
  }, [view, commit]);
}
