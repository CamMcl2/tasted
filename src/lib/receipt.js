// Turns the text of a till receipt into a store, item lines and prices. No browser code in here,
// so it can be tested on its own.
const STORES = [
  ['Tesco', /tesco/i], ["Sainsbury's", /sainsbury/i], ['Asda', /\basda\b/i], ['Aldi', /\baldi\b/i],
  ['Lidl', /\blidl\b/i], ['Morrisons', /morrisons/i], ['Waitrose', /waitrose/i], ['M&S', /marks|m ?& ?s\b/i],
  ['Co-op', /co-?op/i], ['Iceland', /iceland/i],
];

// Lines on a receipt that are not products.
const NOT_ITEMS = /\b(sub ?total|total|balance|to pay|change|cash|card|visa|mastercard|amex|debit|credit|contactless|vat|clubcard|nectar|points|saving|savings|discount|promotion|promo|multibuy|offer|price cut|bag charge|carrier bag|refund|tender|auth|merchant|terminal|receipt|store|tel|www|thank|customer|cashier|items?|qty|aid|pan|seq|ref|reward|coupon|voucher|deposit)\b/i;

// Common till abbreviations, expanded so search has a chance.
const ABBREV = [
  [/\bss\b/g, 'semi skimmed'], [/\bsemi skim\b/g, 'semi skimmed'], [/\bskim\b/g, 'skimmed'], [/\bmlk\b/g, 'milk'],
  [/\bchs\b/g, 'cheese'], [/\bched\b/g, 'cheddar'], [/\bmat\b/g, 'mature'], [/\bchkn\b|\bchick\b/g, 'chicken'],
  [/\bbrst\b/g, 'breast'], [/\bbnna?s?\b|\bbanana\b/g, 'bananas'], [/\bstrwb\w*\b/g, 'strawberries'], [/\bblub\w*\b/g, 'blueberries'],
  [/\btoms?\b/g, 'tomatoes'], [/\bpots?\b(?= ?\d|$)/g, 'potatoes'], [/\bwht\b/g, 'white'], [/\bwmeal\b/g, 'wholemeal'],
  [/\bbrd\b/g, 'bread'], [/\bchoc\b/g, 'chocolate'], [/\bbisc\w*\b/g, 'biscuits'], [/\byog\w*\b/g, 'yoghurt'],
  [/\bsausg?s?\b/g, 'sausages'], [/\bfrz\b/g, 'frozen'], [/\borg\b/g, 'organic'], [/\bveg\b/g, 'vegetables'],
  [/\bjce\b/g, 'juice'], [/\bornge?\b/g, 'orange'], [/\bpnt\b/g, 'peanut'], [/\bbttr\b/g, 'butter'],
];

export function detectStore(text) {
  const top = text.split('\n').slice(0, 8).join(' ');
  return (STORES.find(([, rx]) => rx.test(top)) || STORES.find(([, rx]) => rx.test(text)) || [''])[0];
}

export function parseReceipt(text) {
  const items = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/[|]/g, ' ').replace(/\s+/g, ' ').trim();
    // a product line ends in a price like 1.25, £1.25, 1.25 A, 1,25
    const m = line.match(/^(.*?)[\s£]*(-?\d{1,3}[.,]\d{2})\s*[A-Z*]{0,2}$/);
    if (!m) continue;
    let name = m[1];
    const price = parseFloat(m[2].replace(',', '.'));
    if (!name || price <= 0 || NOT_ITEMS.test(name)) continue;
    name = name
      .replace(/^\d+\s*[x@]\s*/i, '')            // "2 x " / "2 @ "
      .replace(/\b\d+(\.\d+)?\s*(kg|g|ml|cl|l|ltr|pt|pk|x)\b/gi, ' ')   // sizes: 500G, 4PT, 6PK
      .replace(/@.*$/, '')                        // "0.51 kg @ £1.20/kg"
      .replace(/[^A-Za-z&' ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (name.replace(/[^a-z]/gi, '').length < 3) continue;
    items.push({ line: name, price });
  }
  return items;
}

export function searchTermsFor(line, store) {
  let s = ` ${line.toLowerCase()} `;
  for (const [rx, to] of ABBREV) s = s.replace(rx, to);
  if (store) s = s.replace(new RegExp(store.replace(/[^a-z]/gi, '.?'), 'i'), ' ');
  return s.replace(/\b(tesco|sainsburys?|asda|aldi|lidl|morrisons|waitrose|finest|ttd|organic|loose|each|pack)\b/g, ' ')
          .replace(/\s+/g, ' ').trim();
}
