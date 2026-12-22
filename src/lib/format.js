export function timeAgo(dateStr, now = Date.now()) {
  const d = new Date(dateStr);
  const secs = (now - d) / 1000;
  if (secs < 60) return 'just now';
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  if (secs < 604800) return `${Math.floor(secs / 86400)}d ago`;
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function average(...vals) {
  const rated = vals.map(Number).filter(v => v > 0);
  return rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 0;
}

export const productScore = p =>
  (p?.review_count > 0 ? Number(p.score) || average(p.avg_taste, p.avg_value, p.avg_quality) : 0);

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const initialsOf = name =>
  (name || '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

// "3.5" -> 3.5, "" -> null, "1.2.3" -> NaN
export function parsePrice(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  return /^\d{1,4}(\.\d{0,2})?$/.test(t) ? Number(t) : NaN;
}
