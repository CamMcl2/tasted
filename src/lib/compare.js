// Words that say who makes it or how big it is, not what it is. Stripped so "Tesco Braeburn
// Apples 6 pack" and "Sainsbury's Braeburn Apples" both become "braeburn apples".
const STORE_WORDS = /\b(tesco|finest|sainsbury'?s?|taste the difference|asda|extra special|morrisons|the best|waitrose|no\.? ?1|m ?& ?s|marks (and|&) spencer|aldi|specially selected|everyday essentials|lidl|deluxe|co-?op|irresistible|iceland|ocado|our|the|by)\b/gi;

export function coreProductName(p) {
  let s = ` ${p?.name || ''} `.toLowerCase();
  for (const w of (p?.brand || '').toLowerCase().split(/[\s,]+/).filter(w => w.length > 2)) {
    s = s.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), ' ');
  }
  s = s.replace(STORE_WORDS, ' ')
    .replace(/\b\d+(\.\d+)?\s*(g|kg|ml|l|cl|x|pk|pack|s)?\b/g, ' ')
    .replace(/[^a-zà-ÿ' ]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.split(' ').filter(w => w && !/^(and|with|of|in)$/.test(w)).slice(-3).join(' ');
}

// "extra mature cheddar" -> try that, then "mature cheddar", then "cheddar".
export function widerTerms(core) {
  const words = core.split(' ').filter(Boolean);
  return words.map((_, i) => words.slice(i).join(' '));
}
