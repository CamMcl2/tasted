import { useCallback, useEffect, useState } from 'react';
import { supabase, run, friendlyError } from '../lib/supabase.js';
import { reviewsBy } from '../lib/reviews.js';
import { removeAllMyPhotos } from '../lib/photos.js';
import { average, initialsOf, timeAgo } from '../lib/format.js';
import { useAuth, useNav, useToast } from '../contexts.js';
import { AboutData, Avatar, Empty, ProductImage, SettingsIco, Sheet, SheetHead } from '../ui.jsx';
import { ScoreBadge } from '../ReviewBits.jsx';
import { CodeInput } from './Auth.jsx';

export default function ProfileSheet({ userId, reviewsVersion, onClose, z }) {
  const { user } = useAuth();
  const nav = useNav();
  const showToast = useToast();
  const mine = userId === user?.id;
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [state, setState] = useState('loading');
  const [settings, setSettings] = useState(false);

  const load = useCallback(async () => {
    try {
      const [who, rows] = await Promise.all([run(supabase.rpc('profile_summary', { p_user: userId })), reviewsBy(userId, mine)]);
      setProfile(who); setReviews(rows); setState(who ? 'ready' : 'missing');
    } catch { setState('failed'); }
  }, [userId, mine]);
  useEffect(() => { load(); }, [load, reviewsVersion, user?.display_name]);

  async function toggleFollow() {
    if (!user) { nav.open({ type: 'auth', reason: 'Sign in to follow people whose taste you trust.' }); return; }
    const on = !profile.is_following;
    const apply = v => setProfile(p => ({ ...p, is_following: v, followers: p.followers + (v ? 1 : -1) }));
    apply(on);
    try {
      await run(on ? supabase.from('follows').insert({ following_id: userId })
        : supabase.from('follows').delete().eq('follower_id', user.id).eq('following_id', userId));
    } catch (err) { apply(!on); showToast(friendlyError(err)); }
  }

  const title = settings ? 'Settings' : mine ? 'Your profile' : 'Profile';
  return (
    <Sheet label={title} onClose={onClose} z={z} tall>
      <SheetHead title={title} onClose={onClose}>
        {mine && <button className="icon-btn" aria-label={settings ? 'Back to profile' : 'Settings'} aria-pressed={settings} onClick={() => setSettings(s => !s)}><SettingsIco/></button>}
      </SheetHead>
      {settings ? <Settings onDone={() => setSettings(false)} onClose={onClose}/>
        : state === 'loading' ? <div className="skeleton" style={{ height: 220 }}/>
          : state === 'missing' ? <Empty title="This person isn’t on Tasted any more"/>
            : state === 'failed' ? <Empty title="Couldn’t load this profile">Check your connection.<br/><button className="btn btn-secondary" style={{ marginTop: 16 }} onClick={() => { setState('loading'); load(); }}>Try again</button></Empty>
              : <>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 24 }}>
                  <Avatar initials={initialsOf(profile.display_name)} size={80} style={{ marginBottom: 12 }}/>
                  <h3 style={{ fontSize: 22, fontWeight: 800, textAlign: 'center', overflowWrap: 'anywhere' }}>{profile.display_name}</h3>
                  <p className="muted" style={{ fontSize: 13 }}>Joined {new Date(profile.created_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p>
                  <div style={{ display: 'flex', gap: 24, marginTop: 16 }}>
                    {[['Reviews', mine ? reviews.length : profile.reviews], ['Helpful votes', profile.helpful], ['Followers', profile.followers], ['Following', profile.following]].map(([label, n]) => (
                      <div key={label} style={{ textAlign: 'center' }}><div style={{ fontSize: 20, fontWeight: 800 }}>{n}</div><div className="muted" style={{ fontSize: 12 }}>{label}</div></div>
                    ))}
                  </div>
                  {!mine && <button className={`btn btn-sm ${profile.is_following ? 'btn-secondary' : 'btn-primary'}`} style={{ marginTop: 16 }} aria-pressed={profile.is_following} onClick={toggleFollow}>{profile.is_following ? 'Following' : 'Follow'}</button>}
                </div>

                <h4 className="section-title" style={{ marginBottom: 8 }}>{mine ? 'Your reviews' : 'Reviews'}</h4>
                {reviews.length ? reviews.map(r => (
                  <button key={r.id} className="row-btn" style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }} onClick={() => nav.openProduct(r.product)}>
                    <div style={{ width: 52, height: 52, borderRadius: 8, overflow: 'hidden', flexShrink: 0, border: '1px solid var(--border)' }}><ProductImage product={r.product} emojiSize={24}/></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="ellipsis" style={{ fontWeight: 700, fontSize: 14 }}>{r.product.name}</div>
                      {r.text && <div className="ellipsis" style={{ fontSize: 13 }}>{r.text}</div>}
                      <div className="muted" style={{ fontSize: 12 }}>{timeAgo(r.created_at)}{mine && r.is_anonymous ? ' · posted anonymously, only you see it here' : ''}</div>
                    </div>
                    <ScoreBadge value={average(r.taste_rating, r.value_rating, r.quality_rating)} size="sm"/>
                  </button>
                )) : <p className="muted" style={{ fontSize: 14, padding: '12px 0' }}>{mine ? 'You haven’t reviewed anything yet. Scan something from your cupboard to start.' : 'No reviews yet.'}</p>}
              </>}
    </Sheet>
  );
}

function Settings({ onDone, onClose }) {
  const { user, setUser, signOut } = useAuth();
  const nav = useNav();
  const showToast = useToast();
  const [name, setName] = useState(user.display_name || '');
  const [busy, setBusy] = useState(false);

  async function saveName(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setUser(await run(supabase.from('users').update({ display_name: name.trim() }).eq('id', user.id).select().single()));
      showToast('Name changed');
      onDone();
    } catch (err) { showToast(friendlyError(err, 'Couldn’t change your name.')); }
    setBusy(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <form onSubmit={saveName}>
        <label className="field-label" htmlFor="display-name" style={{ display: 'block' }}>Your name on reviews</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input id="display-name" maxLength={30} value={name} onChange={e => setName(e.target.value)}/>
          <button className="btn btn-primary" disabled={busy || !name.trim() || name.trim() === user.display_name}>Save</button>
        </div>
      </form>
      <TwoStep/>
      <AboutData/>
      <button className="btn btn-secondary btn-full" onClick={() => nav.open({ type: 'privacy' })}>Privacy policy</button>
      <button className="btn btn-secondary btn-full" onClick={() => { onClose(); signOut(); }}>Sign out</button>
      <DeleteAccount/>
    </div>
  );
}

// Two-step sign-in with an authenticator app.
function TwoStep() {
  const showToast = useToast();
  const [factor, setFactor] = useState(undefined);     // undefined: checking | null: off | the active one
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const check = useCallback(() => run(supabase.auth.mfa.listFactors()).then(f => setFactor(f.totp[0] || null), () => setFactor(null)), []);
  useEffect(() => { check(); }, [check]);

  async function attempt(work) {
    setBusy(true); setError('');
    try { await work(); } catch (err) {
      setError(/invalid|code/i.test(err?.message || '') ? 'That code didn’t work. Try the newest one in your app.' : friendlyError(err));
    }
    setBusy(false);
  }
  const start = () => attempt(async () => {
    // Clear out a set-up that was started but never finished.
    for (const f of (await run(supabase.auth.mfa.listFactors())).all) {
      if (f.status !== 'verified') await run(supabase.auth.mfa.unenroll({ factorId: f.id }));
    }
    setSetup(await run(supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator app', issuer: 'Tasted' })));
  });
  const confirm = e => {
    e.preventDefault();
    attempt(async () => {
      await run(supabase.auth.mfa.challengeAndVerify({ factorId: setup.id, code }));
      setSetup(null); setCode('');
      await check();
      showToast('Two-step sign-in is on');
    });
  };
  const turnOff = () => attempt(async () => {
    await run(supabase.auth.mfa.unenroll({ factorId: factor.id }));
    setFactor(null);
    showToast('Two-step sign-in is off');
  });

  return (
    <section>
      <div className="field-label">Two-step sign-in</div>
      <p className="muted" style={{ fontSize: 14, marginBottom: 10 }}>
        {factor ? 'On. We ask for a code from your authenticator app when you sign in.' : 'Optional. Adds a code from an authenticator app, so a stolen password isn’t enough to get in.'}
      </p>
      {setup ? (
        <form onSubmit={confirm} style={{ textAlign: 'center' }}>
          <p style={{ fontSize: 14, marginBottom: 10, textAlign: 'left' }}>Scan this with your authenticator app, or <a href={setup.totp.uri}>open it on this phone</a>.</p>
          <img src={setup.totp.qr_code} alt="Code to scan with your authenticator app" width="180" height="180" style={{ background: '#fff', padding: 8, borderRadius: 8 }}/>
          <p className="muted" style={{ fontSize: 13, margin: '10px 0', textAlign: 'left' }}>
            Or type this key: <b style={{ overflowWrap: 'anywhere', color: 'var(--text)' }}>{setup.totp.secret}</b><br/>Keep a copy somewhere safe. You’ll need it if you lose your phone.
          </p>
          <CodeInput value={code} onChange={setCode}/>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => { setSetup(null); setError(''); }}>Cancel</button>
            <button className="btn btn-primary" style={{ flex: 1 }} disabled={busy || code.length !== 6}>Turn on</button>
          </div>
        </form>
      ) : <button className="btn btn-secondary btn-sm" disabled={busy || factor === undefined} onClick={factor ? turnOff : start}>{factor ? 'Turn off' : 'Set up'}</button>}
      {error && <p className="error-note" role="alert" style={{ marginTop: 10 }}>{error}</p>}
    </section>
  );
}

function DeleteAccount() {
  const { signOut } = useAuth();
  const nav = useNav();
  const showToast = useToast();
  const [open, setOpen] = useState(false);
  const [reviewsToo, setReviewsToo] = useState(false);
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    try {
      if (reviewsToo) await removeAllMyPhotos();     // needs the account, so it goes first
      await run(supabase.rpc('delete_my_account', { p_delete_reviews: reviewsToo }));
      nav.goTab('home');
      await signOut();
      showToast('Your account has been deleted');
    } catch (err) { showToast(friendlyError(err, 'Couldn’t delete your account. Please try again.')); setBusy(false); }
  }
  if (!open) return <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>Delete my account</button>;
  return (
    <div className="note" style={{ color: 'var(--text)' }}>
      <b>Delete your account?</b>
      <p style={{ margin: '6px 0 12px' }}>Your name, list and follows go for good. This can’t be undone.</p>
      <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14 }}>
        <input type="checkbox" checked={reviewsToo} onChange={e => setReviewsToo(e.target.checked)} style={{ width: 20, height: 20, padding: 0 }}/>
        <span>Delete my reviews too. If you leave this off, they stay without your name.</span>
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setOpen(false)}>Keep it</button>
        <button className="btn btn-danger" style={{ flex: 1 }} disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete'}</button>
      </div>
    </div>
  );
}
