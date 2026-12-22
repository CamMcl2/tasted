import { createClient } from '@supabase/supabase-js';

// Both are public values (see .env.example). The rules in migrations/ are what protect the data.
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const IS_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase = IS_CONFIGURED ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

// supabase-js resolves with { data, error }. This turns the error into a throw, and gives up on
// requests that hang (shop signal is often one bar).
export async function run(query, ms = 12000) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); });
  try {
    const { data, error } = await Promise.race([query, timeout]);
    if (error) throw error;
    return data;
  } finally { clearTimeout(timer); }
}

// Messages raised by our own database rules (code P0001) are written for people. Others aren't.
export function friendlyError(err, fallback = 'Something went wrong. Please try again.') {
  if (err?.code === 'P0001') return err.message;
  if (err?.message === 'timeout' || /fetch|network/i.test(err?.message || '')) return 'No connection. Check your signal and try again.';
  return fallback;
}
