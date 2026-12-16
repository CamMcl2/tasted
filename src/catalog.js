// ══════════════════════════════════════════════════════════════
// Product catalogue config: categories, review sliders, tags.
// Category names must match tasted_category() in migrations/005.
// ══════════════════════════════════════════════════════════════

export const SUPERMARKETS = [
  'Tesco', "Sainsbury's", 'Asda', 'Aldi', 'Lidl', 'Morrisons',
  'Waitrose', 'M&S', 'Co-op', 'Iceland', 'Ocado',
];

export const CATEGORIES = [
  { name: 'Fruit & Veg',          emoji: '🥦' },
  { name: 'Meat & Poultry',       emoji: '🍗' },
  { name: 'Fish & Seafood',       emoji: '🐟' },
  { name: 'Dairy & Eggs',         emoji: '🥛' },
  { name: 'Cheese',               emoji: '🧀' },
  { name: 'Bakery',               emoji: '🍞' },
  { name: 'Breakfast & Cereal',   emoji: '🥣' },
  { name: 'Ready Meals',          emoji: '🍱' },
  { name: 'Pasta, Rice & Grains', emoji: '🍝' },
  { name: 'Snacks & Crisps',      emoji: '🥨' },
  { name: 'Biscuits & Cakes',     emoji: '🍪' },
  { name: 'Chocolate & Sweets',   emoji: '🍫' },
  { name: 'Drinks',               emoji: '🥤' },
  { name: 'Alcohol',              emoji: '🍷' },
  { name: 'Frozen',               emoji: '🧊' },
  { name: 'Sauces & Condiments',  emoji: '🥫' },
  { name: 'Spreads & Preserves',  emoji: '🍯' },
  { name: 'Tins & Jars',          emoji: '🫙' },
  { name: 'Plant-based',          emoji: '🌱' },
  { name: 'Other',                emoji: '🛒' },
];

const LEGACY_EMOJI = {
  Dairy: '🥛', Meat: '🍗', Fish: '🐟', Snacks: '🥨', Biscuits: '🍪', Spreads: '🍯',
  Eggs: '🥚', Vegetarian: '🌱', Condiments: '🥫', Beverages: '🥤',
};

export function categoryEmoji(cat) {
  return CATEGORIES.find(c => c.name === cat)?.emoji || LEGACY_EMOJI[cat] || '🛒';
}

// ── Taste-profile sliders ────────────────────────────────────
// "Just about right" (JAR) scale, the standard in consumer food testing:
// -2 much too little · -1 a bit too little · 0 just right · +1 a bit too much · +2 much too much.
// A missing key means the reviewer skipped it (N/A).
export const ATTRIBUTES = {
  sweetness:  { label: 'Sweetness',  lo: ['Not sweet at all', 'Not sweet enough'], hi: ['A bit too sweet', 'Far too sweet'] },
  saltiness:  { label: 'Saltiness',  lo: ['Very bland', 'Needs salt'],             hi: ['A bit salty', 'Far too salty'] },
  spiciness:  { label: 'Heat',       lo: ['No kick at all', 'Could be spicier'],   hi: ['A bit too hot', 'Way too hot'] },
  flavour:    { label: 'Flavour',    lo: ['Tasteless', 'A bit weak'],              hi: ['A bit strong', 'Overpowering'] },
  sourness:   { label: 'Tanginess',  lo: ['Flat', 'Could be tangier'],             hi: ['A bit sharp', 'Far too sour'] },
  bitterness: { label: 'Bitterness', lo: ['No bite', 'Could be bolder'],           hi: ['A bit bitter', 'Too bitter'] },
  greasiness: { label: 'Oil & fat',  lo: ['Very dry', 'A bit dry'],                hi: ['A bit greasy', 'Far too greasy'] },
  richness:   { label: 'Richness',   lo: ['Watery', 'A bit thin'],                 hi: ['A bit heavy', 'Too rich'] },
  texture:    { label: 'Texture',    lo: ['Mushy', 'A bit soft'],                  hi: ['A bit tough', 'Rock hard'] },
  crunch:     { label: 'Crunch',     lo: ['Soggy', 'Not crunchy enough'],          hi: ['A bit hard', 'Tooth-breaking'] },
  moisture:   { label: 'Moisture',   lo: ['Very dry', 'A bit dry'],                hi: ['A bit soggy', 'Soggy'] },
  thickness:  { label: 'Thickness',  lo: ['Watery', 'A bit runny'],                hi: ['A bit thick', 'Gloopy'] },
  fizz:       { label: 'Fizz',       lo: ['Flat', 'Could be fizzier'],             hi: ['A bit too fizzy', 'Far too fizzy'] },
  ripeness:   { label: 'Ripeness',   lo: ['Rock hard / unripe', 'A bit underripe'], hi: ['A bit overripe', 'Going off'] },
  portion:    { label: 'Portion',    lo: ['Tiny', 'A bit small'],                  hi: ['Generous', 'Huge'] },
};

export const CATEGORY_ATTRIBUTES = {
  'Fruit & Veg':          ['ripeness', 'sweetness', 'texture'],
  'Meat & Poultry':       ['flavour', 'saltiness', 'greasiness', 'moisture'],
  'Fish & Seafood':       ['flavour', 'saltiness', 'moisture', 'greasiness'],
  'Dairy & Eggs':         ['richness', 'thickness', 'sweetness', 'sourness'],
  'Cheese':               ['flavour', 'saltiness', 'texture', 'richness'],
  'Bakery':               ['moisture', 'crunch', 'flavour', 'portion'],
  'Breakfast & Cereal':   ['sweetness', 'crunch', 'flavour', 'portion'],
  'Ready Meals':          ['flavour', 'saltiness', 'spiciness', 'greasiness', 'portion'],
  'Pasta, Rice & Grains': ['texture', 'flavour', 'portion'],
  'Snacks & Crisps':      ['saltiness', 'crunch', 'greasiness', 'flavour'],
  'Biscuits & Cakes':     ['sweetness', 'crunch', 'moisture', 'portion'],
  'Chocolate & Sweets':   ['sweetness', 'richness', 'texture', 'portion'],
  'Drinks':               ['sweetness', 'flavour', 'fizz', 'sourness'],
  'Alcohol':              ['sweetness', 'bitterness', 'flavour', 'fizz'],
  'Frozen':               ['flavour', 'texture', 'greasiness', 'portion'],
  'Sauces & Condiments':  ['flavour', 'spiciness', 'thickness', 'sweetness', 'saltiness'],
  'Spreads & Preserves':  ['sweetness', 'thickness', 'flavour'],
  'Tins & Jars':          ['flavour', 'saltiness', 'texture'],
  'Plant-based':          ['flavour', 'texture', 'saltiness', 'greasiness'],
  'Other':                ['flavour', 'sweetness', 'saltiness', 'texture'],
};

export function attributesFor(category) {
  return CATEGORY_ATTRIBUTES[category] || CATEGORY_ATTRIBUTES.Other;
}

export function attributeValueLabel(key, v) {
  const a = ATTRIBUTES[key];
  if (!a || v == null) return '';
  const r = Math.round(v);
  if (r === 0) return 'Just right';
  if (r < 0) return a.lo[r <= -2 ? 0 : 1];
  return a.hi[r >= 2 ? 1 : 0];
}

// Summarise aggregated stats {n, avg, dist:[5]} into a short verdict.
export function attributeVerdict(key, stat) {
  if (!stat?.n) return null;
  const dist = stat.dist || [0, 0, 0, 0, 0];
  const justRight = dist[2] / stat.n;
  const low = (dist[0] + dist[1]) / stat.n;
  const high = (dist[3] + dist[4]) / stat.n;
  if (justRight >= low && justRight >= high) return { tone: 'good', text: `${Math.round(justRight * 100)}% say just right` };
  const a = ATTRIBUTES[key];
  if (low > high) return { tone: 'warn', text: `${Math.round(low * 100)}% say ${(a?.lo[1] || 'too little').toLowerCase()}` };
  return { tone: 'warn', text: `${Math.round(high * 100)}% say ${(a?.hi[0] || 'too much').toLowerCase()}` };
}

// ── Quick tags ───────────────────────────────────────────────
export const TAGS = [
  'Great value', 'Better than branded', 'Kid-approved', 'Healthy-ish',
  'Treat', 'Good for cooking', 'Lunchbox', 'Worth it on offer', 'Disappointing',
];
