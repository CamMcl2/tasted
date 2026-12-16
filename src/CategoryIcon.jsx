// Small hand-drawn style illustrations for each aisle, used instead of emoji.
// Every drawing sits on a 64×64 grid with the same outline weight so they read as one set.

const INK = '#3a3226';
const line = { stroke: INK, strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' };

const DRAWINGS = {
  'Fruit & Veg': { bg: '#e3f4dc', el: (<>
    <path d="M32 22c-4-4-14-4-16 6-2 10 5 22 11 22 2 0 3-1 5-1s3 1 5 1c6 0 13-12 11-22-2-10-12-10-16-6z" fill="#ef5a4c" {...line}/>
    <path d="M32 22c0-4 1-7 3-9" fill="none" {...line}/>
    <path d="M35 16c3-5 9-6 12-4-2 5-8 6-12 4z" fill="#6cc04a" {...line}/>
    <path d="M22 30c1-3 3-4 5-4" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".7"/>
  </>) },
  'Meat & Poultry': { bg: '#fbe6d8', el: (<>
    <path d="M38 38l9 9" {...line}/>
    <circle cx="49" cy="45" r="4" fill="#fff" {...line}/><circle cx="45" cy="50" r="4" fill="#fff" {...line}/>
    <path d="M15 27c0-9 8-15 16-13 9 2 13 12 9 20-4 7-12 9-18 7-5-2-7-8-7-14z" fill="#c97b45" {...line}/>
    <path d="M21 24c2-3 5-4 8-4" fill="none" stroke="#f3c29b" strokeWidth="2.6" strokeLinecap="round"/>
  </>) },
  'Fish & Seafood': { bg: '#dcecf8', el: (<>
    <path d="M12 32c6-9 16-12 25-9 5 2 8 5 10 9-2 4-5 7-10 9-9 3-19 0-25-9z" fill="#5aa6e0" {...line}/>
    <path d="M47 32l8-8v16z" fill="#3d8bc8" {...line}/>
    <circle cx="21" cy="30" r="2" fill={INK}/>
    <path d="M30 26c2 4 2 8 0 12" fill="none" {...line} strokeWidth="2"/>
  </>) },
  'Dairy & Eggs': { bg: '#e6eefb', el: (<>
    <path d="M22 24h20v28H22z" fill="#fff" {...line}/>
    <path d="M22 24l4-9h12l4 9z" fill="#5b8fd9" {...line}/>
    <path d="M26 15h12v-4H26z" fill="#fff" {...line}/>
    <path d="M22 34h20" {...line}/>
    <ellipse cx="32" cy="42" rx="4" ry="5" fill="#ffe28a" {...line} strokeWidth="2"/>
  </>) },
  'Cheese': { bg: '#fff3cf', el: (<>
    <path d="M12 40l30-20 10 10v14H12z" fill="#ffd23f" {...line}/>
    <path d="M12 40h40" {...line}/>
    <circle cx="24" cy="44" r="2.5" fill="#e9b400"/><circle cx="38" cy="45" r="3" fill="#e9b400"/>
    <circle cx="44" cy="35" r="2.5" fill="#e9b400"/><circle cx="33" cy="33" r="2" fill="#e9b400"/>
  </>) },
  'Bakery': { bg: '#f8ead8', el: (<>
    <path d="M12 40c0-12 9-20 20-20s20 8 20 20v6H12z" fill="#e0a25a" {...line}/>
    <path d="M23 26l4 7M31 24l3 8M39 26l3 7" {...line}/>
  </>) },
  'Breakfast & Cereal': { bg: '#fdeedd', el: (<>
    <path d="M42 22l10-10" {...line}/>
    <path d="M10 32h44c0 11-9 18-22 18S10 43 10 32z" fill="#f28b4b" {...line}/>
    <circle cx="20" cy="29" r="3.2" fill="#ffcf6b" {...line} strokeWidth="2"/>
    <circle cx="29" cy="27" r="3.2" fill="#ffcf6b" {...line} strokeWidth="2"/>
    <circle cx="38" cy="29" r="3.2" fill="#ffcf6b" {...line} strokeWidth="2"/>
  </>) },
  'Ready Meals': { bg: '#eae4f6', el: (<>
    <path d="M24 12c-2 3 2 5 0 8M32 10c-2 3 2 5 0 8M40 12c-2 3 2 5 0 8" fill="none" {...line} strokeWidth="2"/>
    <rect x="10" y="24" width="44" height="26" rx="6" fill="#fff" {...line}/>
    <path d="M30 24v26M30 36h24" {...line}/>
    <circle cx="20" cy="37" r="5" fill="#f5b041"/>
    <circle cx="42" cy="30" r="3" fill="#7bc96f"/><circle cx="42" cy="43" r="3" fill="#e65c5c"/>
  </>) },
  'Pasta, Rice & Grains': { bg: '#fff1d6', el: (<>
    <path d="M10 34h44c0 10-9 16-22 16S10 44 10 34z" fill="#f6f1e7" {...line}/>
    <path d="M16 34c2-6 6-6 8 0 2-6 6-6 8 0 2-6 6-6 8 0 2-6 6-6 8 0" fill="#f7cf5a" {...line}/>
    <path d="M40 10v18M44 10v18M48 10v18M40 28c0 3 8 3 8 0" fill="none" {...line} strokeWidth="2"/>
  </>) },
  'Snacks & Crisps': { bg: '#fde7e2', el: (<>
    <path d="M18 14h28l-3 6 3 6-3 6 3 6-3 6 3 6H18l3-6-3-6 3-6-3-6 3-6z" fill="#ef6a4f" {...line}/>
    <ellipse cx="32" cy="33" rx="8" ry="6" fill="#ffd166" {...line} strokeWidth="2"/>
  </>) },
  'Biscuits & Cakes': { bg: '#f6e6d6', el: (<>
    <circle cx="32" cy="32" r="19" fill="#d99a55" {...line}/>
    <circle cx="25" cy="25" r="2.6" fill="#5a3a22"/><circle cx="37" cy="23" r="2.2" fill="#5a3a22"/>
    <circle cx="40" cy="36" r="2.8" fill="#5a3a22"/><circle cx="27" cy="39" r="2.4" fill="#5a3a22"/>
    <circle cx="33" cy="31" r="1.8" fill="#5a3a22"/>
  </>) },
  'Chocolate & Sweets': { bg: '#f3e1dc', el: (<>
    <rect x="16" y="12" width="32" height="40" rx="3" fill="#7a4a32" {...line}/>
    <path d="M16 25h32M32 12v18" {...line} strokeWidth="2"/>
    <path d="M16 30l32 6v13a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3z" fill="#e5484d" {...line}/>
  </>) },
  'Drinks': { bg: '#dff3f1', el: (<>
    <path d="M36 8l-4 14" {...line}/>
    <path d="M19 20h26l-3 32H22z" fill="#45c1b4" {...line}/>
    <path d="M20 28h24" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".8"/>
  </>) },
  'Alcohol': { bg: '#f4e0ea', el: (<>
    <path d="M20 12h24c0 13-5 20-12 20s-12-7-12-20z" fill="#fff" {...line}/>
    <path d="M21 20h22c-1 7-5 11-11 11s-10-4-11-11z" fill="#a8324e"/>
    <path d="M20 12h24c0 13-5 20-12 20s-12-7-12-20z" fill="none" {...line}/>
    <path d="M32 32v16M24 52h16" {...line}/>
  </>) },
  'Frozen': { bg: '#e2f1fb', el: (<>
    <path d="M32 12v40M14.7 22l34.6 20M14.7 42l34.6-20" {...line} stroke="#3d9be0" strokeWidth="3"/>
    <path d="M27 15l5 5 5-5M27 49l5-5 5 5M17 28l7-1-2-6M47 36l-7 1 2 6M17 36l7 1-2 6M47 28l-7-1 2-6" fill="none" {...line} stroke="#3d9be0" strokeWidth="2.4"/>
  </>) },
  'Sauces & Condiments': { bg: '#fde3e0', el: (<>
    <path d="M28 8h8v8h-8z" fill="#fff" {...line}/>
    <path d="M26 16h12l3 8v26a3 3 0 0 1-3 3H26a3 3 0 0 1-3-3V24z" fill="#e5392f" {...line}/>
    <rect x="23" y="31" width="18" height="11" fill="#fff" {...line} strokeWidth="2"/>
  </>) },
  'Spreads & Preserves': { bg: '#fbe2e6', el: (<>
    <path d="M18 24h28v24a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z" fill="#c93a5b" {...line}/>
    <path d="M15 16h34v8H15z" fill="#fff" {...line}/>
    <path d="M21 16v8M27 16v8M33 16v8M39 16v8M45 16v8" stroke="#e5484d" strokeWidth="2.4"/>
    <rect x="23" y="32" width="18" height="10" rx="2" fill="#fff" {...line} strokeWidth="2"/>
  </>) },
  'Tins & Jars': { bg: '#e7ecef', el: (<>
    <path d="M18 16v32c0 3 6 5 14 5s14-2 14-5V16" fill="#c8d2d8" {...line}/>
    <ellipse cx="32" cy="16" rx="14" ry="5" fill="#e8eef1" {...line}/>
    <path d="M18 26c0 3 6 5 14 5s14-2 14-5v14c0 3-6 5-14 5s-14-2-14-5z" fill="#f28b4b" {...line}/>
  </>) },
  'Plant-based': { bg: '#e2f5e3', el: (<>
    <path d="M32 52V30" {...line}/>
    <path d="M32 34c-12 0-18-8-18-16 10 0 18 6 18 16z" fill="#58b85c" {...line}/>
    <path d="M32 30c0-10 7-17 18-17 0 10-7 17-18 17z" fill="#8bd16a" {...line}/>
    <path d="M22 52h20" {...line}/>
  </>) },
  'Other': { bg: '#e8edf3', el: (<>
    <path d="M22 26l8-12M42 26l-8-12" {...line}/>
    <path d="M10 26h44l-5 24H15z" fill="#f2b84b" {...line}/>
    <path d="M24 32v12M32 32v12M40 32v12" {...line} strokeWidth="2"/>
  </>) },
};

const LEGACY = {
  Dairy: 'Dairy & Eggs', Meat: 'Meat & Poultry', Fish: 'Fish & Seafood', Snacks: 'Snacks & Crisps',
  Biscuits: 'Biscuits & Cakes', Spreads: 'Spreads & Preserves', Sauces: 'Sauces & Condiments',
  Beverages: 'Drinks', Chocolate: 'Chocolate & Sweets', Cereal: 'Breakfast & Cereal', Bread: 'Bakery',
};

export function CategoryIcon({ category, size = 32, plain = false, style }) {
  const d = DRAWINGS[category] || DRAWINGS[LEGACY[category]] || DRAWINGS.Other;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0, display: 'block', ...style }}>
      {!plain && <circle cx="32" cy="32" r="31" fill={d.bg}/>}
      {d.el}
    </svg>
  );
}

export function categoryTint(category) {
  return (DRAWINGS[category] || DRAWINGS[LEGACY[category]] || DRAWINGS.Other).bg;
}
