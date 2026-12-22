import { supabase } from './supabase.js';

// Sends crashes to the client_errors table so problems on other people's phones are visible.
// No names, emails or ids: just what broke, where, and on which browser.
const NOISE = /ResizeObserver|AbortError|Load failed|Failed to fetch|NetworkError|timeout|Script error/i;
const VERSION = (import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7);
const seen = new Set();

export function reportError(error, screen = '') {
  const message = String(error?.message || error || 'Unknown error');
  if (!import.meta.env.PROD || !supabase || NOISE.test(message) || seen.has(message) || seen.size >= 5) return;
  seen.add(message);
  supabase.from('client_errors').insert({
    message, stack: error?.stack || null, screen, user_agent: navigator.userAgent, app_version: VERSION,
  }).then(() => {}, () => {});
}

export function watchForErrors() {
  window.addEventListener('error', e => reportError(e.error || e.message, 'window'));
  window.addEventListener('unhandledrejection', e => reportError(e.reason, 'promise'));
  // After a deploy the old page may ask for files that no longer exist. Reload once to catch up.
  window.addEventListener('vite:preloadError', e => {
    if (sessionStorage.getItem('tasted.reloaded')) return;
    sessionStorage.setItem('tasted.reloaded', '1');
    e.preventDefault();
    window.location.reload();
  });
}
