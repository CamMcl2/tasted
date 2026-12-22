import { useEffect, useRef, useState } from 'react';
import { CategoryIcon } from '../CategoryIcon.jsx';
import { supabase, SUPABASE_KEY, SUPABASE_URL, friendlyError, run } from '../lib/supabase.js';
import { useAuth, useNav, useToast } from '../contexts.js';
import { Sheet, SheetHead } from '../ui.jsx';

const MIN_PASSWORD = 8;

// Cloudflare Turnstile bot check on sign-up / sign-in. Off until VITE_TURNSTILE_SITE_KEY is set
// (and CAPTCHA protection is switched on in Supabase Auth with the matching secret).
const TURNSTILE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
function useTurnstile(containerRef) {
  const [token, setToken] = useState('');
  const widgetId = useRef(null);
  useEffect(() => {
    if (!TURNSTILE_KEY || !containerRef.current) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.turnstile || widgetId.current != null) return;
      widgetId.current = window.turnstile.render(containerRef.current, {
        sitekey: TURNSTILE_KEY, theme: 'light', size: 'flexible',
        callback: t => setToken(t), 'expired-callback': () => setToken(''), 'error-callback': () => setToken(''),
      });
    };
    if (window.turnstile) render();
    else if (!document.getElementById('cf-turnstile')) {
      const sc = document.createElement('script');
      sc.id = 'cf-turnstile'; sc.async = true; sc.onload = render;
      sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      document.head.appendChild(sc);
    } else document.getElementById('cf-turnstile').addEventListener('load', render);
    return () => { cancelled = true; if (widgetId.current != null && window.turnstile) window.turnstile.remove(widgetId.current); widgetId.current = null; };
  }, [containerRef]);
  // Each token works once, so get a fresh one after every attempt.
  const reset = () => { setToken(''); if (widgetId.current != null && window.turnstile) window.turnstile.reset(widgetId.current); };
  return { enabled: !!TURNSTILE_KEY, token, reset };
}

let googleOn = null;     // asked once per visit
async function googleEnabled() {
  if (googleOn === null) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    googleOn = Boolean((await res.json())?.external?.google);
  }
  return googleOn;
}

function authMessage(err) {
  const m = err?.message || '';
  if (/invalid login/i.test(m)) return 'That email and password don’t match. Check them and try again.';
  if (/already registered/i.test(m)) return 'There’s already an account with that email. Try signing in.';
  if (/not confirmed/i.test(m)) return 'Please confirm your email first. Check your inbox for the link.';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Too many tries. Please wait a minute and try again.';
  if (/captcha/i.test(m)) return 'The bot check didn’t go through. Please try again.';
  if (/weak|pwned|password should/i.test(m)) return m;
  return friendlyError(err);
}

function PasswordInput({ isNew, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <input type={show ? 'text' : 'password'} required minLength={isNew ? MIN_PASSWORD : undefined} aria-label={isNew ? 'New password' : 'Password'}
        placeholder={isNew ? `Password (${MIN_PASSWORD}+ characters)` : 'Password'} autoComplete={isNew ? 'new-password' : 'current-password'}
        style={{ paddingRight: 64 }} {...props}/>
      <button type="button" className="text-link" style={{ position: 'absolute', right: 6, top: 0, bottom: 0, fontSize: 13, padding: '0 8px' }}
        aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(s => !s)}>{show ? 'Hide' : 'Show'}</button>
    </div>
  );
}

// The sign-in sheet. People can browse without it; it opens when something needs an account.
export function AuthSheet({ reason, onClose, z }) {
  const nav = useNav();
  const [mode, setMode] = useState('login');     // login | signup | forgot | sent
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [google, setGoogle] = useState(false);
  const captchaRef = useRef(null);
  const captcha = useTurnstile(captchaRef);

  useEffect(() => { googleEnabled().then(setGoogle, () => {}); }, []);
  const go = next => { setMode(next); setError(''); };

  async function submit(e) {
    e.preventDefault();
    if (captcha.enabled && !captcha.token) { setError('Please complete the check below first.'); return; }
    setBusy(true); setError('');
    const captchaToken = captcha.token || undefined;
    try {
      // Generous limit: a sleeping database can take a while to answer the first request.
      if (mode === 'forgot') {
        await run(supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin, captchaToken }), 25000);
        go('sent');
      } else if (mode === 'signup') {
        const data = await run(supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin, captchaToken } }), 25000);
        if (!data.session) go('sent');
      } else {
        await run(supabase.auth.signInWithPassword({ email, password, options: { captchaToken } }), 25000);
      }
      // The app closes this sheet when the session arrives.
    } catch (err) { setError(authMessage(err)); } finally { setBusy(false); captcha.reset(); }
  }

  async function withGoogle() {
    const { error: err } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
    if (err) setError(authMessage(err));
  }

  const title = { login: 'Sign in', signup: 'Create an account', forgot: 'Reset your password', sent: 'Check your email' }[mode];
  return (
    <Sheet label={title} onClose={onClose} z={z}>
      <SheetHead title={title} onClose={onClose}/>
      <div style={{ maxWidth: 420, margin: '0 auto' }}>
        {reason && mode !== 'sent' && <p className="note" style={{ marginBottom: 16 }}>{reason}</p>}
        {mode === 'sent' ? (
          <p style={{ paddingBottom: 24 }}>We’ve sent a link to <b>{email}</b>. Open it on this device to carry on. It can take a minute, and sometimes lands in spam.</p>
        ) : <>
          {google && mode !== 'forgot' && <>
            <button className="btn btn-secondary btn-full" style={{ height: 48 }} onClick={withGoogle}>
              <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              Continue with Google
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0' }}>
              <div style={{ flex: 1, height: 1, background: 'var(--border)' }}/><span className="muted" style={{ fontSize: 13 }}>or</span><div style={{ flex: 1, height: 1, background: 'var(--border)' }}/>
            </div>
          </>}
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="email" placeholder="Email address" aria-label="Email address" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value.trim())}/>
            {mode !== 'forgot' && <PasswordInput isNew={mode === 'signup'} value={password} onChange={e => setPassword(e.target.value)}/>}
            <div ref={captchaRef} style={{ minHeight: captcha.enabled ? 65 : 0 }}/>
            {error && <p className="error-note" role="alert">{error}</p>}
            <button className="btn btn-primary btn-full" style={{ height: 48 }} disabled={busy}>
              {busy ? 'Please wait…' : { login: 'Sign in', signup: 'Create account', forgot: 'Send reset link' }[mode]}
            </button>
          </form>
          <div className="muted" style={{ textAlign: 'center', marginTop: 16, fontSize: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {mode === 'login' && <button className="text-link" onClick={() => go('forgot')}>Forgotten your password?</button>}
            <span>{mode === 'login' ? 'New to Tasted? ' : 'Already have an account? '}
              <button className="text-link" onClick={() => go(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button>
            </span>
            <span>See what we keep and why in our <button className="text-link" onClick={() => nav.open({ type: 'privacy' })}>privacy policy</button>.</span>
          </div>
        </>}
      </div>
    </Sheet>
  );
}

function FullPage({ icon, title, intro, children }) {
  return (
    <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 400, textAlign: 'center' }}>
        <CategoryIcon category={icon} size={72} style={{ margin: '0 auto 16px' }}/>
        <h1 style={{ fontSize: 26, fontWeight: 800, marginBottom: 8 }}>{title}</h1>
        <p className="muted" style={{ marginBottom: 24 }}>{intro}</p>
        {children}
      </div>
    </div>
  );
}

// First sign-in: pick the name shown on reviews.
export function NameScreen() {
  const { user, setUser, signOut } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true); setError('');
    try {
      const row = await run(supabase.from('users').insert({ id: user.id, display_name: name.trim() }).select().single());
      setUser(row);
    } catch (err) { setError(friendlyError(err, 'Couldn’t save your name. Please try again.')); setBusy(false); }
  }
  return (
    <FullPage icon="Fruit & Veg" title="What should we call you?" intro="This name goes on your reviews. You can change it later, or post any review anonymously.">
      <form onSubmit={save}>
        <input autoFocus placeholder="e.g. Sarah M." aria-label="Display name" value={name} onChange={e => setName(e.target.value)} maxLength={30} style={{ textAlign: 'center', fontSize: 18, marginBottom: 16 }}/>
        {error && <p className="error-note" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
        <button className="btn btn-primary btn-full" style={{ height: 48 }} disabled={!name.trim() || busy}>{busy ? 'Saving…' : 'Get started'}</button>
      </form>
      <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={signOut}>Sign out</button>
    </FullPage>
  );
}

// Second step at sign-in, for accounts with an authenticator app.
export function CodeScreen({ onDone }) {
  const { signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function check(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const factors = await run(supabase.auth.mfa.listFactors());
      await run(supabase.auth.mfa.challengeAndVerify({ factorId: factors.totp[0].id, code }));
      onDone();
    } catch (err) {
      setError(/invalid|code|expired/i.test(err?.message || '') ? 'That code didn’t work. Try the newest one in your app.' : friendlyError(err));
      setCode(''); setBusy(false);
    }
  }
  return (
    <FullPage icon="Other" title="Enter your code" intro="Open your authenticator app and type the 6-digit code for Tasted.">
      <form onSubmit={check}>
        <CodeInput value={code} onChange={setCode}/>
        {error && <p className="error-note" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
        <button className="btn btn-primary btn-full" style={{ height: 48 }} disabled={code.length !== 6 || busy}>{busy ? 'Checking…' : 'Continue'}</button>
      </form>
      <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={signOut}>Sign out</button>
    </FullPage>
  );
}

export function CodeInput({ value, onChange }) {
  return (
    <input autoFocus inputMode="numeric" autoComplete="one-time-code" aria-label="6-digit code" placeholder="123456" value={value}
      onChange={e => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} style={{ textAlign: 'center', fontSize: 24, letterSpacing: 6, marginBottom: 16 }}/>
  );
}

// After following a reset link.
export function NewPasswordSheet({ onClose, z }) {
  const showToast = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await run(supabase.auth.updateUser({ password }));
      showToast('Password changed');
      onClose();
    } catch (err) { setError(/different/i.test(err?.message) ? 'Pick a password you haven’t used here before.' : authMessage(err)); setBusy(false); }
  }
  return (
    <Sheet label="Choose a new password" onClose={onClose} z={z}>
      <SheetHead title="Choose a new password" onClose={onClose}/>
      <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <PasswordInput isNew value={password} onChange={e => setPassword(e.target.value)}/>
        {error && <p className="error-note" role="alert">{error}</p>}
        <button className="btn btn-primary btn-full" style={{ height: 48 }} disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </Sheet>
  );
}
