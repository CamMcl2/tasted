import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CategoryIcon } from './CategoryIcon.jsx';
import { AuthCtx, ListCtx, NavCtx, ToastCtx } from './contexts.js';
import { reportError } from './lib/errors.js';
import { useNavigation } from './lib/nav.js';
import { clearSearchCache } from './lib/products.js';
import { useShoppingList } from './lib/shoppingList.js';
import { IS_CONFIGURED, run, supabase } from './lib/supabase.js';
import { BarcodeIco, CompareIco, Empty, HomeIco, ListIco, SearchIco } from './ui.jsx';
import HomeScreen from './screens/Home.jsx';
import SearchScreen from './screens/Search.jsx';
import ProductPage from './screens/ProductPage.jsx';

// Everything else loads once the first screen is up.
const later = {
  compare: () => import('./screens/Compare.jsx'), list: () => import('./screens/ShoppingList.jsx'),
  scan: () => import('./screens/Scan.jsx'), receipt: () => import('./screens/ReceiptScan.jsx'),
  review: () => import('./screens/ReviewForm.jsx'), profile: () => import('./screens/Profile.jsx'),
  report: () => import('./screens/Report.jsx'), auth: () => import('./screens/Auth.jsx'),
};
const named = name => lazy(() => later.auth().then(m => ({ default: m[name] })));
const NameScreen = named('NameScreen');
const CodeScreen = named('CodeScreen');
const NewPasswordSheet = named('NewPasswordSheet');

const TAB_SCREENS = { home: HomeScreen, search: SearchScreen, compare: lazy(later.compare), list: lazy(later.list) };
const LAYERS = {
  product: ProductPage, profile: lazy(later.profile), scan: lazy(later.scan), receipt: lazy(later.receipt),
  review: lazy(later.review), report: lazy(later.report), auth: named('AuthSheet'),
};

class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { reportError(error, this.props.name); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="scan-overlay" style={{ background: 'var(--bg)', zIndex: this.props.z }}>
        <Empty title="Something went wrong">Sorry about that. Reloading usually fixes it.</Empty>
        <button className="btn btn-primary" onClick={() => window.location.assign('/')}>Reload</button>
      </div>
    );
  }
}

const Splash = () => (
  <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
    <CategoryIcon category="Fruit & Veg" size={56}/>
    <div className="skeleton" style={{ width: 120, height: 12 }}/>
  </div>
);

// Who's signed in. user is null for guests, otherwise their row in `users`, or just { id } until it loads.
function useSession(showToast) {
  const [user, setUser] = useState(null);
  const [gate, setGate] = useState('starting');     // starting | open | code | name
  const [recovering, setRecovering] = useState(false);
  const uid = useRef(null);

  const afterSignIn = useCallback(async id => {
    try {
      const aal = await run(supabase.auth.mfa.getAuthenticatorAssuranceLevel());
      if (uid.current !== id) return;
      if (aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { setGate('code'); return; }
      const row = await run(supabase.from('users').select('*').eq('id', id).maybeSingle());
      if (uid.current !== id) return;
      if (row) setUser(row);
      setGate(row ? 'open' : 'name');
    } catch { if (uid.current === id) setGate(g => (g === 'starting' ? 'open' : g)); }   // offline: carry on
  }, []);

  useEffect(() => {
    const giveUp = setTimeout(() => setGate(g => (g === 'starting' ? 'open' : g)), 4000);
    // This callback must not wait on other Supabase calls: supabase-js holds its auth lock while it
    // runs, so that would freeze every later request. Hence the setTimeout.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const id = session?.user?.id || null;
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (id === uid.current && id) return;          // token refresh, or the tab came back into view
      uid.current = id;
      setUser(id ? { id } : null);
      if (!id) { setGate('open'); return; }
      setTimeout(() => afterSignIn(id), 0);
    });
    return () => { subscription.unsubscribe(); clearTimeout(giveUp); };
  }, [afterSignIn]);

  useEffect(() => {      // came back from an email link that has expired or been used
    if (!/error(_code|_description)?=/.test(window.location.hash)) return;
    showToast('That link has expired. Please ask for a new one.');
    window.history.replaceState(window.history.state, '', '/');
  }, [showToast]);

  const signOut = useCallback(async () => {
    // Even with no signal, sign out on this phone.
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) reportError(error, 'sign out');
  }, []);

  return {
    user, gate, signOut, recovering,
    doneRecovering: () => setRecovering(false),
    setUser: row => { setUser(row); setGate('open'); },
    codeAccepted: () => afterSignIn(uid.current),
  };
}

function BottomNav({ tab, nav }) {
  const item = (id, label, icon) => (
    <button key={id} className={`nav-item${tab === id ? ' active' : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => nav.goTab(id)}>{icon}{label}</button>
  );
  return (
    <nav className="bottom-nav" aria-label="Main">
      {item('home', 'Home', <HomeIco a={tab === 'home'}/>)}
      {item('search', 'Search', <SearchIco/>)}
      <button className="nav-scan" aria-label="Scan a barcode" onClick={() => nav.open({ type: 'scan' })}><BarcodeIco/></button>
      {item('compare', 'Compare', <CompareIco/>)}
      {item('list', 'List', <ListIco a={tab === 'list'}/>)}
    </nav>
  );
}

function Tasted() {
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const showToast = useCallback(message => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const session = useSession(showToast);
  const { user, gate, signOut } = session;
  const nav = useNavigation();
  const { view } = nav;
  const list = useShoppingList(user, showToast);
  const auth = useMemo(() => ({ user, setUser: session.setUser, signOut }), [user, signOut]); // eslint-disable-line react-hooks/exhaustive-deps

  // Goes up when a review is added, changed or removed, so open screens refresh.
  const [reviewsVersion, setReviewsVersion] = useState(0);
  const onReviewsChanged = useCallback(() => { clearSearchCache(); setReviewsVersion(v => v + 1); }, []);

  // Tabs stay loaded once visited, so they keep their place.
  const [visited, setVisited] = useState([view.tab]);
  useEffect(() => { setVisited(v => (v.includes(view.tab) ? v : [...v, view.tab])); }, [view.tab]);

  // Signing in closes the sign-in sheet and carries on with whatever needed it.
  const top = view.layers[view.layers.length - 1];
  useEffect(() => {
    if (!user || gate !== 'open' || top?.type !== 'auth') return;
    if (top.next) nav.replaceTop(top.next); else nav.close();
  }, [user, gate, top]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const fetchRest = setTimeout(() => Object.values(later).forEach(load => load().catch(() => {})), 2500);
    return () => clearTimeout(fetchRest);
  }, []);

  let content;
  if (gate === 'starting') content = <Splash/>;
  else if (gate === 'code') content = <CodeScreen onDone={session.codeAccepted}/>;
  else if (gate === 'name') content = <NameScreen/>;
  else content = <>
    {[...new Set([...visited, view.tab])].map(tab => {
      const Screen = TAB_SCREENS[tab];
      const showing = tab === view.tab;
      return (
        <main key={tab} className="tab-pane" hidden={!showing}>
          <ErrorBoundary name={tab}>
            <Suspense fallback={null}><TabParams showing={showing} params={view.params} Screen={Screen} reviewsVersion={reviewsVersion}/></Suspense>
          </ErrorBoundary>
        </main>
      );
    })}
    <BottomNav tab={view.tab} nav={nav}/>
    {view.layers.map(({ type, ...props }, i) => {
      // Screens deep in the pile are rebuilt when you come back to them.
      if (i < view.layers.length - 4) return null;
      const Layer = LAYERS[type];
      const z = 200 + i * 10;
      return (
        <ErrorBoundary key={`${i}:${type}:${props.id || props.userId || ''}`} name={type} z={z}>
          <Suspense fallback={null}>
            <Layer {...props} z={z} onClose={nav.close} reviewsVersion={reviewsVersion} onReviewsChanged={onReviewsChanged} onSaved={onReviewsChanged}/>
          </Suspense>
        </ErrorBoundary>
      );
    })}
    {session.recovering && user && <Suspense fallback={null}><NewPasswordSheet z={900} onClose={session.doneRecovering}/></Suspense>}
  </>;

  return (
    <AuthCtx.Provider value={auth}><ToastCtx.Provider value={showToast}><ListCtx.Provider value={list}><NavCtx.Provider value={nav}>
      <div style={{ position: 'relative', height: '100%', overflow: 'hidden' }}>
        <Suspense fallback={<Splash/>}>{content}</Suspense>
      </div>
      <div role="status" aria-live="polite">{toast && <div className="toast">{toast}</div>}</div>
    </NavCtx.Provider></ListCtx.Provider></ToastCtx.Provider></AuthCtx.Provider>
  );
}

// A hidden tab keeps the params it was last shown with.
function TabParams({ showing, params, Screen, reviewsVersion }) {
  const last = useRef(params);
  if (showing) last.current = params;
  return <Screen params={last.current} reviewsVersion={reviewsVersion}/>;
}

export default function App() {
  if (!IS_CONFIGURED) return (
    <div style={{ padding: 32, maxWidth: 480, margin: '0 auto' }}>
      <h1 style={{ fontSize: 22, marginBottom: 8 }}>Tasted isn’t connected yet</h1>
      <p>Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see .env.example), then build again.</p>
    </div>
  );
  return <ErrorBoundary name="app"><Tasted/></ErrorBoundary>;
}
