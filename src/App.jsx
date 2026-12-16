/*
 * ╔══════════════════════════════════════════════════════════════╗
 * ║  TASTED — Supermarket Product Review Platform                ║
 * ║  "Know what's worth buying before you buy it."               ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * SETUP: npm install   then   npm run dev
 * Replace the placeholder constants below with your real keys.
 * Note: Calling Anthropic directly from the browser exposes your
 * API key — route it through a backend function in production.
 *
 * ══════════════════════════════════════════════════════════════
 * DATABASE SCHEMA — paste into Supabase SQL Editor
 * ══════════════════════════════════════════════════════════════
 *
 * CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
 *
 * CREATE TABLE users (
 *   id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 *   display_name  TEXT NOT NULL,
 *   avatar_url    TEXT,
 *   is_premium    BOOLEAN DEFAULT FALSE,
 *   created_at    TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * CREATE TABLE products (
 *   id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
 *   barcode               TEXT UNIQUE,
 *   name                  TEXT NOT NULL,
 *   brand                 TEXT,
 *   category              TEXT,
 *   supermarket           TEXT,
 *   image_url             TEXT,
 *   ai_summary            TEXT,
 *   ai_summary_updated_at TIMESTAMPTZ,
 *   created_at            TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * CREATE TABLE reviews (
 *   id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
 *   user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
 *   product_id     UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 *   taste_rating   INTEGER CHECK (taste_rating BETWEEN 1 AND 5),
 *   value_rating   INTEGER CHECK (value_rating BETWEEN 1 AND 5),
 *   quality_rating INTEGER CHECK (quality_rating BETWEEN 1 AND 5),
 *   text           TEXT,
 *   photo_url      TEXT,
 *   is_anonymous   BOOLEAN DEFAULT FALSE,
 *   created_at     TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * CREATE TABLE follows (
 *   follower_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 *   following_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 *   created_at   TIMESTAMPTZ DEFAULT NOW(),
 *   PRIMARY KEY (follower_id, following_id)
 * );
 *
 * CREATE TABLE shopping_list (
 *   id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
 *   user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 *   product_id   UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 *   is_favourite BOOLEAN DEFAULT FALSE,
 *   is_checked   BOOLEAN DEFAULT FALSE,
 *   created_at   TIMESTAMPTZ DEFAULT NOW()
 * );
 *
 * ALTER TABLE users         ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE products      ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE reviews       ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE follows       ENABLE ROW LEVEL SECURITY;
 * ALTER TABLE shopping_list ENABLE ROW LEVEL SECURITY;
 *
 * CREATE POLICY "Public profiles"      ON users         FOR SELECT USING (true);
 * CREATE POLICY "Own profile insert"   ON users         FOR INSERT WITH CHECK (auth.uid() = id);
 * CREATE POLICY "Own profile update"   ON users         FOR UPDATE USING (auth.uid() = id);
 * CREATE POLICY "Products public"      ON products      FOR SELECT USING (true);
 * CREATE POLICY "Auth insert products" ON products      FOR INSERT WITH CHECK (auth.role() = 'authenticated');
 * CREATE POLICY "Auth update products" ON products      FOR UPDATE USING (auth.role() = 'authenticated');
 * CREATE POLICY "Reviews public"       ON reviews       FOR SELECT USING (true);
 * CREATE POLICY "Insert reviews"       ON reviews       FOR INSERT WITH CHECK (true);
 * CREATE POLICY "Follows public"       ON follows       FOR SELECT USING (true);
 * CREATE POLICY "Manage own follows"   ON follows       FOR ALL    USING (auth.uid() = follower_id);
 * CREATE POLICY "Own shopping list"    ON shopping_list FOR ALL    USING (auth.uid() = user_id);
 */

import React, {
  useState, useEffect, useCallback, useRef,
  useContext, createContext, useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import { createClient } from '@supabase/supabase-js';
import { SUPERMARKETS, CATEGORIES, attributesFor, ATTRIBUTES, TAGS } from './catalog.js';
import { CategoryIcon, categoryTint } from './CategoryIcon.jsx';
import { ReceiptScan } from './ReceiptScan.jsx';
import { ScoreBadge, AttributeSlider, TasteProfile, ReviewAttributeChips, REVIEW_CSS } from './ReviewBits.jsx';

// ══════════════════════════════════════════════════════════════
// CONFIGURATION — set in .env (see .env.example)
// ══════════════════════════════════════════════════════════════
const SUPABASE_URL      = import.meta.env.VITE_SUPABASE_URL      || 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const ANTHROPIC_API_KEY = 'YOUR_ANTHROPIC_API_KEY';
const STRIPE_KEY        = 'YOUR_STRIPE_KEY'; // eslint-disable-line no-unused-vars
const OFF_BASE          = 'https://world.openfoodfacts.org/api/v2/product';

// When the Fastify API is deployed, set VITE_API_URL in Netlify env vars.
// Falls back to direct Supabase calls if not set.
const API_URL  = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const HAS_API  = API_URL.length > 0;

const IS_DEMO  = SUPABASE_URL === 'YOUR_SUPABASE_URL';
const supabase = IS_DEMO
  ? null
  : createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ══════════════════════════════════════════════════════════════
// MOCK DATA
// ══════════════════════════════════════════════════════════════
const MOCK_PRODUCTS = [
  { id:'p1', barcode:'5000169100224', name:'Extra Mature Cheddar', brand:'Cathedral City', category:'Cheese', supermarket:'Tesco', image_url:null, price:3.50, avg_taste:4.6, avg_value:4.2, avg_quality:4.5, review_count:48, ai_summary:'Consistently praised for its sharp, mature bite and clean finish. Shoppers consider it excellent value for a premium cheddar, though some wish the packaging were more resealable. A reliable staple for cheese boards and cooking alike.' },
  { id:'p2', barcode:'5010251082583', name:'Thick Cut Seville Orange Marmalade', brand:'Tiptree', category:'Spreads', supermarket:'Waitrose', image_url:null, price:2.95, avg_taste:4.8, avg_value:3.9, avg_quality:4.7, review_count:23, ai_summary:'A rich, bittersweet marmalade with generous peel chunks and authentic Seville orange depth. The premium price divides opinion, but most feel it is well justified by the quality. A weekend breakfast essential.' },
  { id:'p3', barcode:'5000295122863', name:'Total 0% Fat Free Greek Yogurt', brand:'Fage', category:'Dairy', supermarket:"Sainsbury's", image_url:null, price:2.20, avg_taste:4.4, avg_value:4.0, avg_quality:4.6, review_count:61, ai_summary:'Exceptionally thick and creamy despite zero fat content. A firm favourite for healthy breakfasts and cooking — the neutral flavour divides some but the protein content and consistency earn near-universal respect.' },
  { id:'p4', barcode:'5052034600015', name:'Dark Chocolate Digestives', brand:"McVitie's", category:'Biscuits', supermarket:'Asda', image_url:null, price:1.89, avg_taste:4.9, avg_value:4.3, avg_quality:4.5, review_count:112, ai_summary:'The undisputed dunking biscuit of choice. The ratio of dark chocolate to digestive base is widely considered perfect, and they hold their structure in tea better than most rivals. Outstanding value in multipack form.' },
  { id:'p5', barcode:'5052034200004', name:'Dry Cured Smoked Back Bacon', brand:'M&S Collection', category:'Meat', supermarket:'M&S', image_url:null, price:3.75, avg_taste:4.7, avg_value:3.6, avg_quality:4.8, review_count:34, ai_summary:'Premium dry-cured rashers delivering intense smokiness with minimal shrinkage in the pan. The quality is undeniable and worth the price as a weekend treat, though everyday value is mixed versus supermarket own-label.' },
  { id:'p6', barcode:'20411337', name:'Free Range Medium Eggs (6)', brand:'Aldi Specially Selected', category:'Eggs', supermarket:'Aldi', image_url:null, price:1.39, avg_taste:4.5, avg_value:4.9, avg_quality:4.4, review_count:89, ai_summary:'Outstanding value free-range eggs with noticeably rich, golden yolks. Shoppers consistently rate these above far pricier alternatives — a genuinely standout Aldi proposition that earns repeat purchases across all demographics.' },
  { id:'p7', barcode:'20721234', name:'Sourdough Bloomer', brand:'Lidl Bakery', category:'Bakery', supermarket:'Lidl', image_url:null, price:1.29, avg_taste:4.3, avg_value:4.9, avg_quality:4.2, review_count:44, ai_summary:'Genuinely impressive sourdough for the price — proper tang, decent crust, and a moist crumb. Some note it dries out quickly, but toasted it is exceptional value and far better than most budget alternatives.' },
  { id:'p8', barcode:'5052034700014', name:'Plant Kitchen No-Beef Mince', brand:'M&S Plant Kitchen', category:'Vegetarian', supermarket:'M&S', image_url:null, price:3.00, avg_taste:3.8, avg_value:3.5, avg_quality:4.0, review_count:5, ai_summary:null },
];

const MOCK_REVIEWS = [
  { id:'r1', product_id:'p1', user_id:'u2', display_name:'Sarah M.', initials:'SM', taste_rating:5, value_rating:4, quality_rating:5, text:"Absolutely love this cheddar. The sharpness is just right — not overwhelming but genuinely mature. Goes brilliantly on a jacket potato or in a toastie. Been buying it for years.", is_anonymous:false, created_at:'2026-05-08T14:23:00Z' },
  { id:'r2', product_id:'p1', user_id:'u3', display_name:'James T.', initials:'JT', taste_rating:4, value_rating:4, quality_rating:4, text:"Solid everyday cheddar. Not the cheapest but consistently good quality. Always stock up when it's on offer at Tesco — usually drops to £2.50.", is_anonymous:false, created_at:'2026-05-06T09:15:00Z' },
  { id:'r3', product_id:'p1', user_id:null, display_name:'Anonymous', initials:null, taste_rating:5, value_rating:5, quality_rating:5, text:'Best cheddar you can buy in a supermarket. Full stop. Everything else is a pale imitation.', is_anonymous:true, created_at:'2026-05-04T18:40:00Z' },
  { id:'r4', product_id:'p4', user_id:'u2', display_name:'Sarah M.', initials:'SM', taste_rating:5, value_rating:4, quality_rating:5, text:'Dangerous to have in the house. The chocolate-to-biscuit ratio is genuinely perfect and they hold up in tea without going immediately mushy.', is_anonymous:false, created_at:'2026-05-07T20:10:00Z' },
  { id:'r5', product_id:'p3', user_id:'u4', display_name:'Priya K.', initials:'PK', taste_rating:4, value_rating:4, quality_rating:5, text:'My go-to for overnight oats. The consistency is incredible and it keeps me full until lunch. Slightly pricey but the quality is absolutely worth it.', is_anonymous:false, created_at:'2026-05-05T07:45:00Z' },
  { id:'r6', product_id:'p5', user_id:'u3', display_name:'James T.', initials:'JT', taste_rating:5, value_rating:3, quality_rating:5, text:"Sunday breakfast is not complete without these. Shrinks barely at all in the pan and the smokiness tastes real, not artificial. Pricey for everyday use though.", is_anonymous:false, created_at:'2026-05-03T09:00:00Z' },
  { id:'r7', product_id:'p6', user_id:'u2', display_name:'Sarah M.', initials:'SM', taste_rating:5, value_rating:5, quality_rating:4, text:'How Aldi can sell free-range eggs this good at this price I will never understand. The yolks are deep orange and genuinely taste fresh.', is_anonymous:false, created_at:'2026-05-09T11:30:00Z' },
  { id:'r8', product_id:'p2', user_id:'u4', display_name:'Priya K.', initials:'PK', taste_rating:5, value_rating:4, quality_rating:5, text:'Proper bittersweet marmalade with huge chunks of peel. Nothing else comes close for a Sunday morning with proper toast. Worth every penny.', is_anonymous:false, created_at:'2026-05-07T08:15:00Z' },
];

const MOCK_USERS = [
  { id:'u1', display_name:'Alex Chen',  initials:'AC', is_premium:false, review_count:14, followers:23,  following:18 },
  { id:'u2', display_name:'Sarah M.',   initials:'SM', is_premium:true,  review_count:67, followers:142, following:38 },
  { id:'u3', display_name:'James T.',   initials:'JT', is_premium:false, review_count:28, followers:15,  following:22 },
  { id:'u4', display_name:'Priya K.',   initials:'PK', is_premium:false, review_count:31, followers:44,  following:29 },
];


// Pre-populated UK product catalogue for shopping list autocomplete
const UK_PRODUCTS_DB = [
  { name:'Semi-Skimmed Milk (4 pints)', brand:'Tesco', category:'Dairy', supermarket:'Tesco' },
  { name:'Whole Milk (6 pints)', brand:"Sainsbury's", category:'Dairy', supermarket:"Sainsbury's" },
  { name:'Cravendale Filtered Milk (2L)', brand:'Cravendale', category:'Dairy', supermarket:'Various' },
  { name:'Anchor Salted Butter (250g)', brand:'Anchor', category:'Dairy', supermarket:'Various' },
  { name:'Lurpak Slightly Salted Butter', brand:'Lurpak', category:'Dairy', supermarket:'Various' },
  { name:'Total 0% Greek Yogurt (500g)', brand:'Fage', category:'Dairy', supermarket:"Sainsbury's" },
  { name:'Activia Natural Yogurt (4 pack)', brand:'Danone', category:'Dairy', supermarket:'Various' },
  { name:'Clotted Cream (227g)', brand:"Rodda's", category:'Dairy', supermarket:'Various' },
  { name:'Extra Mature Cheddar (400g)', brand:'Cathedral City', category:'Cheese', supermarket:'Tesco' },
  { name:'Mature Cheddar (400g)', brand:'Davidstow', category:'Cheese', supermarket:'Various' },
  { name:'Brie (200g)', brand:'President', category:'Cheese', supermarket:'Waitrose' },
  { name:'Stilton (200g)', brand:'Long Clawson', category:'Cheese', supermarket:'Waitrose' },
  { name:'Mozzarella (125g)', brand:'Galbani', category:'Cheese', supermarket:'Various' },
  { name:'Parmesan (100g)', brand:'Grana Padano', category:'Cheese', supermarket:'Various' },
  { name:'Smoked Back Bacon (300g)', brand:'M&S Collection', category:'Meat', supermarket:'M&S' },
  { name:'British Beef Mince (500g)', brand:'Tesco', category:'Meat', supermarket:'Tesco' },
  { name:'Free Range Chicken Breasts (500g)', brand:"Sainsbury's", category:'Meat', supermarket:"Sainsbury's" },
  { name:'Pork Sausages (8 pack)', brand:'Richmond', category:'Meat', supermarket:'Various' },
  { name:'Chicken Thighs (800g)', brand:'Asda', category:'Meat', supermarket:'Asda' },
  { name:'Lamb Mince (500g)', brand:"Sainsbury's", category:'Meat', supermarket:"Sainsbury's" },
  { name:'Smoked Salmon (100g)', brand:'Loch Fyne', category:'Fish', supermarket:'Various' },
  { name:'Cod Fillets (2 pack)', brand:'Birds Eye', category:'Fish', supermarket:'Various' },
  { name:'King Prawns (180g)', brand:'Tesco', category:'Fish', supermarket:'Tesco' },
  { name:'Tuna Chunks in Spring Water', brand:'John West', category:'Fish', supermarket:'Various' },
  { name:'Sourdough Bloomer', brand:'Lidl Bakery', category:'Bakery', supermarket:'Lidl' },
  { name:'Seeded Batch Loaf', brand:'Warburtons', category:'Bakery', supermarket:'Various' },
  { name:'White Farmhouse Loaf', brand:'Hovis', category:'Bakery', supermarket:'Various' },
  { name:'Bagels (5 pack)', brand:'New York Bakeli', category:'Bakery', supermarket:'Various' },
  { name:'Croissants (4 pack)', brand:'Lidl Bakery', category:'Bakery', supermarket:'Lidl' },
  { name:'Crumpets (6 pack)', brand:'Warburtons', category:'Bakery', supermarket:'Various' },
  { name:'Dark Chocolate Digestives', brand:"McVitie's", category:'Biscuits', supermarket:'Various' },
  { name:'Milk Chocolate Hobnobs', brand:"McVitie's", category:'Biscuits', supermarket:'Various' },
  { name:'Bourbon Creams', brand:"Fox's", category:'Biscuits', supermarket:'Various' },
  { name:'Jaffa Cakes (12 pack)', brand:"McVitie's", category:'Biscuits', supermarket:'Various' },
  { name:'Rich Tea Biscuits', brand:"McVitie's", category:'Biscuits', supermarket:'Various' },
  { name:'Shortbread Rounds', brand:'Walkers', category:'Biscuits', supermarket:'Various' },
  { name:'Custard Creams', brand:"Crawford's", category:'Biscuits', supermarket:'Various' },
  { name:'Ready Salted Crisps (6 pack)', brand:'Walkers', category:'Snacks', supermarket:'Various' },
  { name:'Prawn Cocktail Crisps (6 pack)', brand:'Walkers', category:'Snacks', supermarket:'Various' },
  { name:'Kettle Chips Sea Salt (150g)', brand:'Kettle', category:'Snacks', supermarket:'Various' },
  { name:'Pringles Original (200g)', brand:'Pringles', category:'Snacks', supermarket:'Various' },
  { name:'Nakd Cocoa Mint Bar', brand:'Nakd', category:'Snacks', supermarket:'Various' },
  { name:'Tracker Bars (6 pack)', brand:'Tracker', category:'Snacks', supermarket:'Various' },
  { name:'Thick Cut Seville Orange Marmalade', brand:'Tiptree', category:'Spreads', supermarket:'Waitrose' },
  { name:'Strawberry Jam (370g)', brand:'Bonne Maman', category:'Spreads', supermarket:'Various' },
  { name:'Smooth Peanut Butter (340g)', brand:'Whole Earth', category:'Spreads', supermarket:'Various' },
  { name:'Crunchy Peanut Butter (340g)', brand:'Whole Earth', category:'Spreads', supermarket:'Various' },
  { name:'Nutella (400g)', brand:'Nutella', category:'Spreads', supermarket:'Various' },
  { name:'Marmite (250g)', brand:'Marmite', category:'Spreads', supermarket:'Various' },
  { name:'Lemon Curd (312g)', brand:"Tesco Finest", category:'Spreads', supermarket:'Tesco' },
  { name:'Orange Juice Not From Concentrate (1L)', brand:'Tropicana', category:'Drinks', supermarket:'Various' },
  { name:'Sparkling Water (6x500ml)', brand:'Buxton', category:'Drinks', supermarket:'Various' },
  { name:'Oat Milk Barista Edition (1L)', brand:'Oatly', category:'Drinks', supermarket:'Various' },
  { name:'Diet Coke (6x330ml cans)', brand:'Coca-Cola', category:'Drinks', supermarket:'Various' },
  { name:'Yorkshire Tea (80 bags)', brand:'Yorkshire Tea', category:'Drinks', supermarket:'Various' },
  { name:'PG Tips (80 bags)', brand:'PG Tips', category:'Drinks', supermarket:'Various' },
  { name:'Nescafe Original (200g)', brand:'Nescafe', category:'Drinks', supermarket:'Various' },
  { name:'Innocent Orange Juice (900ml)', brand:'Innocent', category:'Drinks', supermarket:'Various' },
  { name:'Free Range Medium Eggs (6)', brand:'Aldi Specially Selected', category:'Eggs', supermarket:'Aldi' },
  { name:'Free Range Large Eggs (12)', brand:'Clarence Court', category:'Eggs', supermarket:'Waitrose' },
  { name:'Organic Free Range Eggs (6)', brand:"Sainsbury's Organic", category:'Eggs', supermarket:"Sainsbury's" },
  { name:'Baby Spinach (200g)', brand:'Tesco', category:'Fruit & Veg', supermarket:'Tesco' },
  { name:'Avocados (2 pack)', brand:"Sainsbury's", category:'Fruit & Veg', supermarket:"Sainsbury's" },
  { name:'Cherry Tomatoes (400g)', brand:'Waitrose', category:'Fruit & Veg', supermarket:'Waitrose' },
  { name:'Tenderstem Broccoli (200g)', brand:'M&S', category:'Fruit & Veg', supermarket:'M&S' },
  { name:'Strawberries (400g)', brand:'Tesco', category:'Fruit & Veg', supermarket:'Tesco' },
  { name:'Bananas (5 pack)', brand:'Fairtrade', category:'Fruit & Veg', supermarket:'Various' },
  { name:'Garden Peas (900g)', brand:'Birds Eye', category:'Frozen', supermarket:'Various' },
  { name:'Oven Chips (1.25kg)', brand:'McCain', category:'Frozen', supermarket:'Various' },
  { name:'Margherita Pizza', brand:"Dr. Oetker", category:'Frozen', supermarket:'Various' },
  { name:'Fish Fingers (10 pack)', brand:'Birds Eye', category:'Frozen', supermarket:'Various' },
  { name:'Ben & Jerry\'s Cookie Dough (465ml)', brand:"Ben & Jerry's", category:'Frozen', supermarket:'Various' },
  { name:'Chicken Tikka Masala', brand:'Tesco Finest', category:'Ready Meals', supermarket:'Tesco' },
  { name:'Spaghetti Bolognese', brand:"Sainsbury's Taste the Diff.", category:'Ready Meals', supermarket:"Sainsbury's" },
  { name:'Macaroni Cheese', brand:'M&S', category:'Ready Meals', supermarket:'M&S' },
  { name:'Chicken Korma with Rice', brand:'Waitrose', category:'Ready Meals', supermarket:'Waitrose' },
  { name:'Heinz Tomato Ketchup (700g)', brand:'Heinz', category:'Condiments', supermarket:'Various' },
  { name:"Hellmann's Real Mayonnaise (430g)", brand:"Hellmann's", category:'Condiments', supermarket:'Various' },
  { name:"Colman's English Mustard (100g)", brand:"Colman's", category:'Condiments', supermarket:'Various' },
  { name:'Tabasco Original (60ml)', brand:'Tabasco', category:'Condiments', supermarket:'Various' },
  { name:'Soy Sauce (150ml)', brand:'Kikkoman', category:'Condiments', supermarket:'Various' },
  { name:'Plant Kitchen No-Beef Mince', brand:'M&S Plant Kitchen', category:'Vegetarian', supermarket:'M&S' },
  { name:'Quorn Mince (500g)', brand:'Quorn', category:'Vegetarian', supermarket:'Various' },
  { name:'Linda McCartney Sausages (6 pack)', brand:'Linda McCartney', category:'Vegetarian', supermarket:'Various' },
  { name:'Oat So Simple Original (10 sachets)', brand:'Quaker', category:'Dairy', supermarket:'Various' },
  { name:'Porridge Oats (1kg)', brand:'Scott\'s', category:'Dairy', supermarket:'Various' },
];

// ══════════════════════════════════════════════════════════════
// GLOBAL STYLES
// ══════════════════════════════════════════════════════════════
const GLOBAL_CSS = `
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --bg:#f8f8f8;--surface:#fff;--surface2:#f2f4f6;--text:#1a1a1a;--muted:#6b7280;
  --border:#e0e0e0;--accent:#4A7FA5;--accent-h:#3d6d91;--accent-light:#e8f1f8;
  --amber:#F5A623;--amber-bg:#fff8ed;--danger:#e53e3e;--success:#38a169;
  --nav:68px;--radius:12px;--radius-sm:8px;--tr:.2s ease;
  --shadow:0 1px 3px rgba(0,0,0,.08),0 1px 2px rgba(0,0,0,.05);
  --shadow-md:0 4px 12px rgba(0,0,0,.08);--shadow-lg:0 8px 24px rgba(0,0,0,.1);
}
@media(prefers-color-scheme:dark){:root{
  --bg:#121212;--surface:#1e1e1e;--surface2:#272727;--text:#f0f0f0;--muted:#9ca3af;
  --border:#333;--accent-light:#1a2e3d;--amber-bg:#1a1200;
  --shadow:0 1px 3px rgba(0,0,0,.4);--shadow-md:0 4px 12px rgba(0,0,0,.4);--shadow-lg:0 8px 24px rgba(0,0,0,.5);
}}
html{height:100%;height:-webkit-fill-available}
body{min-height:100%;min-height:-webkit-fill-available}
html,body,#root{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;background:var(--bg);color:var(--text);font-size:16px;line-height:1.5;-webkit-font-smoothing:antialiased}
#root{height:100vh;height:100dvh;overflow:hidden}
button{cursor:pointer;font-family:inherit;border:none;background:none}
a{color:var(--accent);text-decoration:none}
input,textarea,select{font-family:inherit;font-size:15px;background:var(--surface);color:var(--text);border:1.5px solid var(--border);border-radius:var(--radius-sm);padding:11px 13px;width:100%;outline:none;transition:border-color var(--tr)}
input:focus,textarea:focus,select:focus{border-color:var(--accent)}
input::placeholder,textarea::placeholder{color:var(--muted)}

.screen{position:absolute;inset:0;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain;padding-bottom:calc(var(--nav) + env(safe-area-inset-bottom,0px) + 12px);animation:fadeUp .22s ease both}
.screen-head{background:var(--surface);padding:calc(14px + env(safe-area-inset-top,0px)) 16px 12px;position:sticky;top:0;z-index:10;border-bottom:1px solid var(--border)}
.list-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 6px;font-size:13px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.mini-spinner{width:16px;height:16px;border-radius:50%;border:2px solid var(--border);border-top-color:var(--accent);animation:spin .7s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:40px 24px;color:var(--muted)}
.dropdown{position:absolute;left:16px;right:16px;top:100%;margin-top:-6px;background:var(--surface);border:1px solid var(--border);border-radius:12px;z-index:20;box-shadow:var(--shadow-lg);overflow:hidden;max-height:60vh;overflow-y:auto}
.dropdown-row{display:flex;gap:10px;padding:10px 14px;width:100%;text-align:left;align-items:center;border-bottom:1px solid var(--border)}
.receipt-cta{display:flex;align-items:center;gap:12px;margin:12px 16px 0;padding:12px 14px;border-radius:var(--radius);background:var(--accent);color:#fff;font-size:15px;line-height:1.3;width:calc(100% - 32px);box-shadow:var(--shadow-md)}
.list-end{text-align:center;color:var(--muted);font-size:13px;padding:16px}
.link-btn{color:var(--accent);font-weight:600;font-size:14px;padding:8px 0}
.search-clear{position:absolute;right:6px;width:32px;height:32px;border-radius:50%;font-size:20px;line-height:1;color:var(--muted)}
.chip-icon{display:inline-flex;align-items:center;gap:6px;padding-left:6px}
input[type=search]::-webkit-search-cancel-button{display:none}
@keyframes fadeUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}

.card{background:var(--surface);border-radius:var(--radius);box-shadow:var(--shadow);overflow:hidden;transition:box-shadow var(--tr)}
.card:active{box-shadow:var(--shadow-md)}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 20px;border-radius:9999px;font-size:15px;font-weight:600;transition:opacity var(--tr),transform var(--tr),background var(--tr);border:none}
.btn:active{transform:scale(.97)}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn-primary{background:var(--accent);color:#fff}
.btn-primary:hover:not(:disabled){background:var(--accent-h)}
.btn-secondary{background:var(--surface2);color:var(--text)}
.btn-secondary:hover{background:var(--border)}
.btn-ghost{background:transparent;color:var(--muted)}
.btn-danger{background:var(--danger);color:#fff}
.btn-full{width:100%}
.btn-sm{padding:7px 14px;font-size:13px}

.badge{display:inline-flex;align-items:center;gap:3px;padding:3px 9px;border-radius:9999px;font-size:12px;font-weight:600}
.badge-accent{background:var(--accent-light);color:var(--accent)}
.badge-amber{background:var(--amber-bg);color:#a06010}
.badge-success{background:#e6f4ea;color:var(--success)}
.badge-premium{background:linear-gradient(135deg,#b8860b,#f0c030);color:#1a1a1a}

.skeleton{background:linear-gradient(90deg,var(--surface2) 25%,var(--border) 50%,var(--surface2) 75%);background-size:200% 100%;animation:shimmer 1.6s infinite;border-radius:var(--radius-sm)}
@keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}

.chip-row{display:flex;gap:8px;overflow-x:auto;padding:4px 0 8px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.chip-row::-webkit-scrollbar{display:none}
.chip{flex-shrink:0;padding:6px 14px;border-radius:9999px;border:1.5px solid var(--border);background:var(--surface);font-size:13px;font-weight:500;color:var(--muted);cursor:pointer;white-space:nowrap;transition:all var(--tr)}
.chip.active{background:var(--accent);color:#fff;border-color:var(--accent)}

.divider{height:1px;background:var(--border);margin:16px 0}

.modal-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px);z-index:200;display:flex;align-items:flex-end;justify-content:center;animation:fadeIn .15s ease both}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
.modal-sheet{background:var(--surface);border-radius:20px 20px 0 0;width:100%;max-width:640px;max-height:92vh;max-height:calc(100dvh - env(safe-area-inset-top,0px) - 16px);overflow-y:auto;overscroll-behavior:contain;animation:slideUp .25s ease both;padding:20px;padding-bottom:calc(32px + env(safe-area-inset-bottom,0px))}
.modal-sheet.tall{max-height:96vh;max-height:calc(100dvh - env(safe-area-inset-top,0px) - 8px)}
.sheet-back{position:sticky;top:0;height:0;z-index:6}
.sheet-back button{position:absolute;top:12px;left:12px;background:rgba(0,0,0,.5);border-radius:9999px;padding:9px;color:#fff;display:flex;box-shadow:0 2px 8px rgba(0,0,0,.2)}
@keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
.modal-handle{width:36px;height:4px;background:var(--border);border-radius:2px;margin:0 auto 20px}

.toast{position:fixed;bottom:calc(var(--nav) + 16px);left:50%;transform:translateX(-50%);background:var(--text);color:var(--bg);padding:10px 20px;border-radius:9999px;font-size:14px;font-weight:500;z-index:999;white-space:nowrap;animation:toastIn .2s ease both;box-shadow:var(--shadow-lg)}
@keyframes toastIn{from{opacity:0;transform:translateX(-50%) translateY(8px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}

.toggle{position:relative;width:44px;height:24px;flex-shrink:0}
.toggle input{opacity:0;width:0;height:0;position:absolute}
.toggle-track{position:absolute;inset:0;background:var(--border);border-radius:24px;transition:background var(--tr);cursor:pointer}
.toggle-track::before{content:'';position:absolute;height:18px;width:18px;left:3px;top:3px;background:#fff;border-radius:50%;transition:transform .2s}
.toggle input:checked~.toggle-track{background:var(--accent)}
.toggle input:checked~.toggle-track::before{transform:translateX(20px)}

.search-wrap{position:relative;display:flex;align-items:center}
.search-wrap svg{position:absolute;left:12px;color:var(--muted);pointer-events:none;flex-shrink:0}
.search-wrap input{padding-left:40px}

.rating-track{flex:1;height:8px;background:var(--surface2);border-radius:4px;overflow:hidden}
.rating-fill{height:100%;background:var(--amber);border-radius:4px;transition:width .6s ease}

::-webkit-scrollbar{width:5px}
::-webkit-scrollbar-track{background:transparent}
::-webkit-scrollbar-thumb{background:var(--border);border-radius:3px}

.section-head{display:flex;align-items:center;justify-content:space-between;padding:16px 16px 8px}
.section-title{font-size:18px;font-weight:700}

.scan-overlay{position:fixed;inset:0;padding-top:env(safe-area-inset-top,0px);background:#000;z-index:400;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px}
.viewfinder{position:relative;width:256px;height:256px}
.vf-corner{position:absolute;width:32px;height:32px;border-style:solid;border-color:var(--accent);transition:all .2s ease}
.vf-corner.tl{top:0;left:0;border-width:3px 0 0 3px;border-radius:6px 0 0 0}
.vf-corner.tr{top:0;right:0;border-width:3px 3px 0 0;border-radius:0 6px 0 0}
.vf-corner.bl{bottom:0;left:0;border-width:0 0 3px 3px;border-radius:0 0 0 6px}
.vf-corner.br{bottom:0;right:0;border-width:0 3px 3px 0;border-radius:0 0 6px 0}
.vf-detected .vf-corner{border-color:#22c55e;width:42px;height:42px}
.vf-detected{background:rgba(34,197,94,.12);border-radius:12px}
.scan-line{position:absolute;left:4px;right:4px;height:2px;background:linear-gradient(90deg,transparent,var(--accent),transparent);animation:scanline 2s ease-in-out infinite}
@keyframes scanline{0%,100%{top:8px}50%{top:calc(100% - 10px)}}
@keyframes pulse-green{0%,100%{opacity:1}50%{opacity:.5}}
@keyframes spin{to{transform:rotate(360deg)}}

.product-hero{width:100%;height:220px;object-fit:cover;background:var(--surface2)}
.product-hero-placeholder{width:100%;height:220px;background:var(--surface2);display:flex;align-items:center;justify-content:center;font-size:64px}
`;

// ══════════════════════════════════════════════════════════════
// UTILS
// ══════════════════════════════════════════════════════════════
// Strip characters that break PostgREST's or()/ilike filter syntax.
function cleanSearch(q) {
  return (q || '').replace(/[,()*%_\\:"]/g, ' ').replace(/\s+/g, ' ').trim();
}

// ── Open Food Facts credit ──────────────────────────────────────
// Product facts come from Open Food Facts under the Open Database Licence (ODbL);
// their photos are CC BY-SA. Both need a visible credit with links.
const OFF_SITE   = 'https://world.openfoodfacts.org';
const ODBL_URL   = 'https://opendatacommons.org/licenses/odbl/1-0/';
const CCBYSA_URL = 'https://creativecommons.org/licenses/by-sa/3.0/deed.en';
const isOffImage = url => !!url && url.includes('openfoodfacts.org');
const extLink = { target:'_blank', rel:'noopener noreferrer' };
function OffCredit({ product }) {
  const link = { color:'var(--muted)', textDecoration:'underline' };
  const code = product?.barcode;
  return (
    <div style={{fontSize:12,color:'var(--muted)',lineHeight:1.5,marginTop:20}}>
      {code && !product?.is_fresh ? (
        <>Product details from <a style={link} href={`${OFF_SITE}/product/${encodeURIComponent(code)}`} {...extLink}>Open Food Facts</a>
        {' '}(<a style={link} href={ODBL_URL} {...extLink}>ODbL</a>). Spotted a mistake? You can fix it there.</>
      ) : (
        <>Catalogue data from <a style={link} href={OFF_SITE} {...extLink}>Open Food Facts</a> (<a style={link} href={ODBL_URL} {...extLink}>ODbL</a>).</>
      )}
      {isOffImage(product?.image_url) && (
        <> Photo by Open Food Facts contributors, <a style={link} href={CCBYSA_URL} {...extLink}>CC BY-SA</a>.</>
      )}
    </div>
  );
}
function AboutData() {
  const link = { color:'var(--accent)' };
  return (
    <div style={{fontSize:13,color:'var(--muted)',lineHeight:1.55}}>
      <div style={{fontWeight:600,fontSize:14,color:'var(--text)',marginBottom:6}}>About Tasted's product data</div>
      <p style={{marginBottom:8}}>
        Tasted's product catalogue contains data from <a style={link} href={OFF_SITE} {...extLink}>Open Food Facts</a>,
        {' '}available under the <a style={link} href={ODBL_URL} {...extLink}>Open Database License (ODbL)</a>.
        Individual product facts are under the Database Contents License, and product photos are by Open Food Facts
        contributors under <a style={link} href={CCBYSA_URL} {...extLink}>CC BY-SA</a>.
      </p>
      <p>We tidy names, sort products into aisles and tag supermarket own-label items. Reviews and ratings are written by
        Tasted users and are not part of the Open Food Facts data.</p>
    </div>
  );
}

// Open Food Facts serves several sizes; ask for the 400px one instead of full-size.
function productImageUrl(url) {
  if (!url) return null;
  if (url.includes('images.openfoodfacts.org')) return url.replace(/\.(full|\d+)\.jpg$/, '.400.jpg');
  return url;
}

function ProductImage({ product, size, emojiSize = 32, className, style = {} }) {
  const [failed, setFailed] = useState(false);
  const src = productImageUrl(product?.image_url);
  useEffect(() => { setFailed(false); }, [src]);
  if (!src || failed) {
    return (
      <div className={className ? `${className}-placeholder` : undefined}
        style={{display:'flex',alignItems:'center',justifyContent:'center',
          width:'100%',height:'100%',background:categoryTint(product?.category),...style}}>
        <CategoryIcon category={product?.category} size={Math.round(emojiSize*1.5)} plain/>
      </div>
    );
  }
  return (
    <img src={src} alt={product?.name || ''} loading="lazy" decoding="async"
      className={className} onError={() => setFailed(true)}
      style={{width:'100%',height:'100%',objectFit:'contain',background:'#fff',...style}}/>
  );
}

function fmt(dateStr) {
  const d = new Date(dateStr);
  const diff = (Date.now() - d) / 1000;
  if (diff < 60)    return 'just now';
  if (diff < 3600)  return `${Math.floor(diff/60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
  if (diff < 604800)return `${Math.floor(diff/86400)}d ago`;
  return d.toLocaleDateString('en-GB', { day:'numeric', month:'short' });
}

function avg(...vals) {
  const valid = vals.filter(v => v > 0);
  return valid.length ? valid.reduce((a,b) => a+b, 0) / valid.length : 0;
}


// ══════════════════════════════════════════════════════════════
// ICONS
// ══════════════════════════════════════════════════════════════
const Icon = ({ d, size=22, strokeWidth=2, fill='none', stroke='currentColor', ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke}
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...p}>
    {Array.isArray(d) ? d.map((dd,i)=><path key={i} d={dd}/>) : <path d={d}/>}
  </svg>
);

const HomeIco    = ({a}) => <Icon fill={a?'currentColor':'none'} d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z M9 22V12h6v10"/>;
const SearchIco  = () => <Icon d={['M11 11m-8 0a8 8 0 1016 0 8 8 0 00-16 0','M21 21l-4.35-4.35']}/>;
const CompareIco = () => <Icon d={['M9 3H5a2 2 0 00-2 2v14a2 2 0 002 2h4','M19 3h-4a2 2 0 00-2 2v14a2 2 0 002 2h4a2 2 0 002-2V5a2 2 0 00-2-2z']}/>;
const ListIco    = ({a}) => <Icon fill={a?'currentColor':'none'} d={['M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2','M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2','M9 12h6M9 16h4']}/>;
const BarcodeIco = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
    <path d="M3 5v14M6 5v14M9.5 5v14M13 5v14M16 5v14M19 5v14M21 5v4M21 15v4M1 5v4M1 15v4"/>
  </svg>
);
const BackIco    = () => <Icon d="M19 12H5M12 5l-7 7 7 7"/>;
const PlusIco    = () => <Icon d="M12 5v14M5 12h14"/>;
const CheckIco   = () => <Icon d="M20 6L9 17l-5-5"/>;
const XIco       = () => <Icon d="M18 6L6 18M6 6l12 12"/>;
const StarIco    = ({f}) => <Icon fill={f?'#F5A623':'none'} stroke={f?'#F5A623':'#d1d5db'} d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>;
const UserIco    = () => <Icon d={['M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2','M12 3a4 4 0 100 8 4 4 0 000-8z']}/>;
const HeartIco   = ({f}) => <Icon fill={f?'#e53e3e':'none'} stroke={f?'#e53e3e':'currentColor'} d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>;
const CamIco     = () => <Icon d={['M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z','M12 17a4 4 0 100-8 4 4 0 000 8z']}/>;
const SettingsIco= () => <Icon d={['M12 15a3 3 0 100-6 3 3 0 000 6z','M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z']}/>;
const ShopIco    = () => <Icon d={['M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z','M3 6h18','M16 10a4 4 0 01-8 0']}/>;
const TrendIco   = () => <Icon d="M23 6l-9.5 9.5-5-5L1 18 M17 6h6v6"/>;

// ══════════════════════════════════════════════════════════════
// CONTEXTS
// ══════════════════════════════════════════════════════════════
const AuthCtx     = createContext(null);
const ToastCtx    = createContext(null);
const NavCtx      = createContext(null);
const ShopListCtx = createContext(null);

// ══════════════════════════════════════════════════════════════
// STYLE INJECTOR
// ══════════════════════════════════════════════════════════════
function StyleInjector() {
  useEffect(() => {
    const el = document.createElement('style');
    el.textContent = GLOBAL_CSS + REVIEW_CSS;
    document.head.appendChild(el);
    return () => document.head.removeChild(el);
  }, []);
  return null;
}

// ══════════════════════════════════════════════════════════════
// BASE COMPONENTS
// ══════════════════════════════════════════════════════════════
function Toast({ message }) {
  return <div className="toast">{message}</div>;
}

function Avatar({ initials, url, size=36, style={} }) {
  const colors = ['#4A7FA5','#7A5FA5','#A55F7A','#5FA57A','#A5875F'];
  const bg = initials ? colors[initials.charCodeAt(0) % colors.length] : '#888';
  return (
    <div style={{ width:size, height:size, borderRadius:'50%', background: url?'transparent':bg,
      display:'flex', alignItems:'center', justifyContent:'center',
      color:'#fff', fontWeight:700, fontSize:size*0.35, flexShrink:0, overflow:'hidden', ...style }}>
      {url ? <img src={url} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}}/> : (initials||'?')}
    </div>
  );
}

function StarDisplay({ value=0, size=18, showNum=false }) {
  const stars = [1,2,3,4,5];
  return (
    <span style={{display:'inline-flex',alignItems:'center',gap:2}}>
      {stars.map(s => (
        <svg key={s} width={size} height={size} viewBox="0 0 24 24"
          fill={value>=s?'#F5A623':value>=s-0.5?'url(#half)':'none'}
          stroke={value>=s-0.5?'#F5A623':'#d1d5db'}
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <defs>
            <linearGradient id="half"><stop offset="50%" stopColor="#F5A623"/><stop offset="50%" stopColor="transparent"/></linearGradient>
          </defs>
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>
      ))}
      {showNum && <span style={{fontSize:size*0.9,color:'var(--muted)',marginLeft:4}}>{value.toFixed(1)}</span>}
    </span>
  );
}

function StarPicker({ value, onChange, label }) {
  const [hover, setHover] = useState(0);
  return (
    <div>
      {label && <div style={{fontSize:13,color:'var(--muted)',marginBottom:6}}>{label}</div>}
      <div style={{display:'flex',gap:6}}>
        {[1,2,3,4,5].map(s => (
          <button type="button" key={s} aria-label={`${s} star${s>1?"s":""}`} onMouseEnter={()=>setHover(s)} onMouseLeave={()=>setHover(0)}
            onClick={()=>onChange(s)} style={{background:'none',border:'none',padding:2,cursor:'pointer'}}>
            <svg width="28" height="28" viewBox="0 0 24 24"
              fill={(hover||value)>=s?'#F5A623':'none'}
              stroke={(hover||value)>=s?'#F5A623':'#d1d5db'}
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ checked, onChange }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/>
      <span className="toggle-track"/>
    </label>
  );
}

function SkeletonProductCard() {
  return (
    <div className="card" style={{padding:16,display:'flex',gap:12}}>
      <div className="skeleton" style={{width:72,height:72,borderRadius:10,flexShrink:0}}/>
      <div style={{flex:1,display:'flex',flexDirection:'column',gap:8}}>
        <div className="skeleton" style={{height:16,width:'70%'}}/>
        <div className="skeleton" style={{height:13,width:'40%'}}/>
        <div className="skeleton" style={{height:13,width:'90%'}}/>
      </div>
    </div>
  );
}

function RatingBar({ label, value }) {
  return (
    <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:10}}>
      <span style={{fontSize:13,color:'var(--muted)',width:52,flexShrink:0}}>{label}</span>
      <div className="rating-track"><div className="rating-fill" style={{width:`${(value/5)*100}%`}}/></div>
      <span style={{fontSize:13,fontWeight:600,width:26,textAlign:'right'}}>{value.toFixed(1)}</span>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// PRODUCT CARD
// ══════════════════════════════════════════════════════════════
function ProductCard({ product, reviewer, onClick }) {
  if (!product) return null;
  const overall = Number(product.score) || avg(product.avg_taste||0, product.avg_value||0, product.avg_quality||0);
  const reviews = product.review_count || 0;
  return (
    <div className="card" style={{margin:'0 16px 12px',cursor:'pointer'}} onClick={()=>onClick(product)}>
      <div style={{display:'flex',gap:12,padding:12,alignItems:'center'}}>
        <div style={{width:72,height:72,borderRadius:10,background:'#fff',flexShrink:0,overflow:'hidden',
          border:'1px solid var(--border)'}}>
          <ProductImage product={product}/>
        </div>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontWeight:700,fontSize:15,lineHeight:1.3,overflow:'hidden',display:'-webkit-box',
            WebkitLineClamp:2,WebkitBoxOrient:'vertical'}}>{product.name}</div>
          <div style={{fontSize:13,color:'var(--muted)',marginTop:2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>
            {[product.brand, product.category].filter(Boolean).join(' · ')}
          </div>
          <div style={{display:'flex',gap:6,marginTop:6,flexWrap:'wrap',alignItems:'center'}}>
            {reviews > 0
              ? <span style={{fontSize:12,color:'var(--muted)'}}>{reviews} review{reviews===1?'':'s'}</span>
              : <span className="badge" style={{background:'var(--surface2)',color:'var(--muted)',fontSize:11}}>Be the first to review</span>}
            {product.buy_again_pct != null && reviews > 0 && (
              <span className="badge badge-success" style={{fontSize:11}}>{product.buy_again_pct}% would buy again</span>
            )}
          </div>
          {reviewer && (
            <div style={{display:'flex',alignItems:'center',gap:6,marginTop:6}}>
              <Avatar initials={reviewer.initials || reviewer.display_name?.slice(0,2)} size={20}/>
              <span style={{fontSize:12,color:'var(--muted)'}}>{reviewer.display_name} reviewed this</span>
            </div>
          )}
        </div>
        <ScoreBadge value={reviews > 0 ? overall : 0}/>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// REVIEW CARD
// ══════════════════════════════════════════════════════════════
function ReviewCard({ review, compact=false }) {
  const name = review.is_anonymous ? 'Anonymous'
    : (review.display_name || review.users?.display_name || 'Shopper');
  const initials = review.is_anonymous ? null : (review.initials || name.slice(0,2).toUpperCase());
  const overall = avg(review.taste_rating, review.value_rating, review.quality_rating);
  return (
    <div style={{padding:'14px 0',borderBottom:'1px solid var(--border)'}}>
      <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}>
        <Avatar initials={initials} url={review.users?.avatar_url} size={32}/>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontWeight:600,fontSize:14}}>{name}</div>
          <div style={{fontSize:12,color:'var(--muted)'}}>
            {[fmt(review.created_at), review.store, review.price_paid != null ? `£${Number(review.price_paid).toFixed(2)}` : null].filter(Boolean).join(' · ')}
          </div>
        </div>
        <ScoreBadge value={overall} size="sm"/>
      </div>
      {review.would_buy_again != null && (
        <div style={{fontSize:13,fontWeight:600,marginBottom:8,color:review.would_buy_again?'var(--success)':'var(--danger)'}}>
          {review.would_buy_again ? 'Would buy again' : 'Wouldn’t buy again'}
        </div>
      )}
      {!compact && (
        <div style={{display:'flex',gap:16,marginBottom:8}}>
          {[['Taste',review.taste_rating],['Value',review.value_rating],['Quality',review.quality_rating]].map(([l,v])=>(
            <div key={l} style={{fontSize:12,color:'var(--muted)'}}>{l} <b style={{color:'var(--text)'}}>{v}/5</b></div>
          ))}
        </div>
      )}
      {!compact && <ReviewAttributeChips attributes={review.attributes}/>}
      {review.text && <p style={{fontSize:14,lineHeight:1.6,color:'var(--text)'}}>{review.text}</p>}
      {!compact && review.tags?.length > 0 && (
        <div style={{display:'flex',flexWrap:'wrap',gap:6,marginTop:8}}>
          {review.tags.map(t=><span key={t} className="badge badge-accent">{t}</span>)}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// AUTH SCREEN
// ══════════════════════════════════════════════════════════════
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

function AuthScreen() {
  const [mode, setMode] = useState('login'); // login | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { setUser } = useContext(AuthCtx);
  const { showToast } = useContext(ToastCtx);
  const captchaRef = useRef(null);
  const captcha = useTurnstile(captchaRef);

  async function handleEmailAuth(e) {
    e.preventDefault();
    if (captcha.enabled && !captcha.token) { setError('Please complete the check below first.'); return; }
    setLoading(true); setError('');
    // Timeout promise — give up after 25 seconds (Supabase free tier can be slow to wake up)
    const timeout = new Promise((_,reject) =>
      setTimeout(()=>reject(new Error('Request timed out. Your database may be waking up — wait 2 minutes and try again.')), 25000)
    );
    try {
      if (IS_DEMO) {
        setUser({ ...MOCK_USERS[0], isNew: mode==='signup' });
        showToast('Signed in (demo mode)');
        return;
      }
      if (mode === 'signup') {
        const { error } = await Promise.race([
          supabase.auth.signUp({ email, password, options: {
            emailRedirectTo: window.location.origin,
            ...(captcha.token ? { captchaToken: captcha.token } : {}),
          } }),
          timeout,
        ]);
        if (error) throw error;
        showToast('Account created! You can now sign in.');
      } else {
        const { data, error } = await Promise.race([
          supabase.auth.signInWithPassword({ email, password,
            ...(captcha.token ? { options: { captchaToken: captcha.token } } : {}) }),
          timeout,
        ]);
        if (error) throw error;
        // Let onAuthStateChange handle setting the full user profile
        // Just clear loading — the listener will update user state
      }
    } catch(err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally { setLoading(false); captcha.reset(); }
  }

  async function handleGoogle() {
    if (IS_DEMO) { setUser({ ...MOCK_USERS[0] }); showToast('Signed in (demo mode)'); return; }
    setError('');
    // If Google isn't switched on in Supabase, the redirect lands on a raw error page,
    // so check the public auth settings first and explain instead.
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY } });
      const settings = await res.json();
      if (settings?.external && !settings.external.google) {
        setError('Google sign-in isn\'t available yet. Please use email for now.');
        return;
      }
    } catch { /* fall through and try anyway */ }
    const { error } = await supabase.auth.signInWithOAuth({ provider:'google', options:{ redirectTo: window.location.origin } });
    if (error) setError(error.message);
  }

  return (
    <div style={{minHeight:'100dvh',background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center',padding:24}}>
      <div style={{width:'100%',maxWidth:400}}>
        <div style={{textAlign:'center',marginBottom:40}}>
          <CategoryIcon category="Other" size={64} style={{margin:'0 auto 8px'}}/>
          <h1 style={{fontSize:32,fontWeight:800,letterSpacing:-1}}>Tasted</h1>
          <p style={{color:'var(--muted)',marginTop:6,fontSize:15}}>Know what's worth buying before you buy it.</p>
        </div>

        <button className="btn btn-secondary btn-full" style={{marginBottom:16,height:48,fontSize:15}} onClick={handleGoogle}>
          <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
          Continue with Google
        </button>

        <div style={{display:'flex',alignItems:'center',gap:12,margin:'20px 0'}}>
          <div style={{flex:1,height:1,background:'var(--border)'}}/>
          <span style={{color:'var(--muted)',fontSize:13}}>or</span>
          <div style={{flex:1,height:1,background:'var(--border)'}}/>
        </div>

        <form onSubmit={handleEmailAuth} style={{display:'flex',flexDirection:'column',gap:12}}>
          <input type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)} required/>
          <input type="password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={6}/>
          {captcha.enabled && <div ref={captchaRef} style={{minHeight:65}}/>}
          {error && <p style={{fontSize:13,color:'var(--danger)',padding:'8px 12px',background:'#fef2f2',borderRadius:8}}>{error}</p>}
          <button type="submit" className="btn btn-primary btn-full" style={{height:48}} disabled={loading}>
            {loading ? 'Please wait…' : mode==='login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p style={{textAlign:'center',marginTop:20,fontSize:14,color:'var(--muted)'}}>
          {mode==='login' ? "Don't have an account? " : "Already have an account? "}
          <button onClick={()=>setMode(m=>m==='login'?'signup':'login')}
            style={{color:'var(--accent)',fontWeight:600,background:'none',border:'none',cursor:'pointer'}}>
            {mode==='login' ? 'Sign up' : 'Sign in'}
          </button>
        </p>
        {IS_DEMO && (
          <p style={{textAlign:'center',marginTop:12,fontSize:12,color:'var(--muted)',background:'var(--surface2)',padding:'8px 12px',borderRadius:8}}>
            Running in demo mode — no real Supabase connection needed.
          </p>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// ONBOARDING
// ══════════════════════════════════════════════════════════════
function OnboardingScreen() {
  const { user, setUser } = useContext(AuthCtx);
  const { showToast } = useContext(ToastCtx);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleContinue() {
    if (!name.trim()) return;
    setLoading(true);
    try {
      if (IS_DEMO) {
        setUser({ ...user, display_name: name.trim(), isNew: false });
        showToast('Welcome to Tasted!');
        return;
      }
      const { error } = await supabase.from('users').insert({
        id: user.id, display_name: name.trim(),
      });
      if (error) throw error;
      setUser({ ...user, display_name: name.trim(), isNew: false });
      showToast('Welcome to Tasted!');
    } catch(err) {
      showToast('Could not save your name — try again.');
    } finally { setLoading(false); }
  }

  return (
    <div style={{minHeight:'100dvh',background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center',padding:24}}>
      <div style={{width:'100%',maxWidth:400,textAlign:'center'}}>
        <CategoryIcon category="Fruit & Veg" size={72} style={{margin:'0 auto 16px'}}/>
        <h2 style={{fontSize:26,fontWeight:800,marginBottom:8}}>What should we call you?</h2>
        <p style={{color:'var(--muted)',marginBottom:32}}>Choose a display name for your reviews. You can change this later.</p>
        <input placeholder="e.g. Sarah M." value={name} onChange={e=>setName(e.target.value)}
          style={{textAlign:'center',fontSize:18,marginBottom:16}} maxLength={30}/>
        <button className="btn btn-primary btn-full" style={{height:48}} onClick={handleContinue}
          disabled={!name.trim()||loading}>
          {loading ? 'Saving…' : 'Get started →'}
        </button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// HOME SCREEN
// ══════════════════════════════════════════════════════════════
function HomeScreen({ onProduct, onBrowse, onReceipt }) {
  const { user } = useContext(AuthCtx);
  const [popular, setPopular] = useState([]);
  const [trending, setTrending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef(0);
  const { navigate } = useContext(NavCtx);

  const load = useCallback(async () => {
    if (IS_DEMO) {
      await new Promise(r=>setTimeout(r,300));
      setPopular(MOCK_PRODUCTS);
      setTrending(MOCK_PRODUCTS.slice(0,6));
      setLoading(false); setRefreshing(false);
      return;
    }
    const cols = 'id,barcode,name,brand,category,image_url,stores,score,avg_taste,avg_value,avg_quality,review_count,buy_again_pct,attribute_stats,top_tags,avg_price';
    const [popRes, trendRes] = await Promise.allSettled([
      // "Popular in the UK" is a hand-picked placeholder list for now (products.featured_rank,
      // set in the database), until there is enough review activity to rank products for real.
      supabase.from('products').select(cols)
        .not('featured_rank','is',null).order('featured_rank',{ ascending:true }).limit(30),
      supabase.from('products').select(cols)
        .gt('review_count', 0).eq('is_uk', true)
        .order('weekly_review_count', { ascending:false })
        .order('review_count', { ascending:false })
        .limit(10),
    ]);
    if (popRes.status==='fulfilled') setPopular(popRes.value.data||[]);
    setTrending(trendRes.status==='fulfilled' ? (trendRes.value.data||[]) : []);
    setLoading(false); setRefreshing(false);
  }, []);

  useEffect(()=>{ load(); }, [load]);

  function handleTouchStart(e){ startY.current = e.touches[0].clientY; }
  function handleTouchEnd(e){
    if(e.currentTarget.scrollTop<=0 && e.changedTouches[0].clientY - startY.current > 80 && !refreshing){
      setRefreshing(true); load();
    }
  }

  const firstName = (user?.display_name || '').split(' ')[0];

  return (
    <div className="screen" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      {/* Header */}
      <div className="screen-head" style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <div>
          <h1 style={{fontSize:24,fontWeight:800,letterSpacing:-0.5}}>Tasted</h1>
          <p style={{fontSize:13,color:'var(--muted)'}}>{firstName ? `Hi ${firstName}, what are you trying today?` : "Know what's worth buying."}</p>
        </div>
        <button onClick={()=>navigate('profile',{userId:user?.id})} style={{background:'none',border:'none'}} aria-label="Your profile">
          <Avatar initials={user?.initials||user?.display_name?.slice(0,2)||'?'} size={38}/>
        </button>
      </div>

      {refreshing && (
        <div style={{textAlign:'center',padding:'12px',color:'var(--muted)',fontSize:13}}>Refreshing…</div>
      )}

      <button className="receipt-cta" onClick={onReceipt}>
        <svg width="40" height="40" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="31" fill="#fff"/>
          <path d="M20 12h24v40l-4-3-4 3-4-3-4 3-4-3-4 3z" fill="#fff" stroke="#3a3226" strokeWidth="2.6" strokeLinejoin="round"/>
          <path d="M25 22h14M25 29h14M25 36h9" stroke="#3a3226" strokeWidth="2.6" strokeLinecap="round"/>
        </svg>
        <span style={{flex:1,textAlign:'left'}}>
          <b>Just been shopping?</b><br/>
          <span style={{fontSize:13,opacity:.9}}>Scan your receipt and rate what you bought</span>
        </span>
        <span style={{fontSize:20}}>›</span>
      </button>

      {/* Trending on Tasted: only once a few products have reviews */}
      {trending.length >= 3 && <>
        <div className="section-head" style={{marginTop:8}}>
          <span className="section-title">Trending on Tasted</span>
        </div>
        <div style={{display:'flex',gap:12,overflowX:'auto',padding:'0 16px 16px',scrollbarWidth:'none'}}>
          {trending.map(p=>{
            const o = Number(p.score) || avg(p.avg_taste||0,p.avg_value||0,p.avg_quality||0);
            return (
              <div key={p.id} className="card" style={{width:148,flexShrink:0,cursor:'pointer'}} onClick={()=>onProduct(p)}>
                <div style={{height:110,background:'#fff',position:'relative'}}>
                  <ProductImage product={p} emojiSize={40}/>
                  <div style={{position:'absolute',top:6,right:6}}><ScoreBadge value={o} size="sm"/></div>
                </div>
                <div style={{padding:10}}>
                  <div style={{fontSize:13,fontWeight:700,lineHeight:1.3,overflow:'hidden',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}}>{p.name}</div>
                  <div style={{fontSize:11,color:'var(--muted)',marginTop:2,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{p.brand}</div>
                </div>
              </div>
            );
          })}
        </div>
      </>}

      {/* Browse aisles */}
      <div className="section-head" style={{marginTop:8}}>
        <span className="section-title">Browse aisles</span>
      </div>
      <div className="aisle-grid">
        {CATEGORIES.filter(c=>c.name!=='Other').slice(0,12).map(c=>(
          <button key={c.name} className="aisle" onClick={()=>onBrowse?.(c.name)}>
            <CategoryIcon category={c.name} size={44}/><span>{c.name}</span>
          </button>
        ))}
      </div>
      <div style={{padding:'0 16px 4px'}}>
        <button className="link-btn" onClick={()=>onBrowse?.('')}>See all aisles and products →</button>
      </div>

      {/* Popular in the UK */}
      <div className="section-head" style={{marginTop:12}}>
        <span className="section-title">Popular in the UK</span>
      </div>
      {loading ? (
        [1,2,3].map(i=><SkeletonProductCard key={i}/>)
      ) : popular.length === 0 ? (
        <div className="empty">
          <CategoryIcon category="Other" size={64}/>
          <div style={{fontWeight:700,margin:'12px 0 4px'}}>Nothing here yet</div>
          <div style={{fontSize:14}}>Scan something from your cupboard and be the first to review it.</div>
        </div>
      ) : (
        popular.map(p => <ProductCard key={p.id} product={p} onClick={onProduct}/>)
      )}
      <p style={{fontSize:11,color:'var(--muted)',textAlign:'center',padding:'20px 12px 4px',lineHeight:1.5}}>
        Product data from <a style={{color:'inherit'}} href={OFF_SITE} {...extLink}>Open Food Facts</a>,
        {' '}available under the <a style={{color:'inherit'}} href={ODBL_URL} {...extLink}>Open Database License</a>.
      </p>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// SEARCH SCREEN
// ══════════════════════════════════════════════════════════════
// Results are cached per (query, store, aisle, page) for the session, so going back to
// something you already searched is instant.
const SEARCH_PAGE = 30;
const searchCache = new Map();

async function fetchSearchPage(query, sup, cat, page) {
  const key = `${query}|${sup}|${cat}|${page}`;
  if (searchCache.has(key)) return searchCache.get(key);
  let rows;
  if (IS_DEMO) {
    let r = MOCK_PRODUCTS;
    if (query) r = r.filter(p => `${p.name} ${p.brand}`.toLowerCase().includes(query.toLowerCase()));
    if (sup)   r = r.filter(p => p.supermarket === sup);
    if (cat)   r = r.filter(p => p.category === cat);
    rows = r.slice(page * SEARCH_PAGE, (page + 1) * SEARCH_PAGE);
  } else {
    // Straight to Supabase (search_products() uses a trigram index, ~1ms in the database),
    // so search works even when the API is down.
    const { data, error } = await Promise.race([
      supabase.rpc('search_products', {
        q: query, p_store: sup || '', p_category: cat || '',
        p_limit: SEARCH_PAGE, p_offset: page * SEARCH_PAGE,
      }),
      new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 8000)),
    ]);
    if (error) throw error;
    rows = data || [];
  }
  searchCache.set(key, rows);
  return rows;
}

function SearchScreen({ onProduct, initialCategory = '' }) {
  const [q, setQ] = useState('');
  const [supermarket, setSupermarket] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [results, setResults] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);      // first page of a new search
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const reqId = useRef(0);                           // ignore answers to searches that are out of date
  const debounce = useRef(null);
  const sentinel = useRef(null);

  const runSearch = useCallback(async (query, sup, cat) => {
    const id = ++reqId.current;
    const cq = cleanSearch(query);
    setLoading(true); setFailed(false);
    try {
      const rows = await fetchSearchPage(cq, sup, cat, 0);
      if (id !== reqId.current) return;
      setResults(rows); setPage(0); setHasMore(rows.length === SEARCH_PAGE);
    } catch {
      if (id !== reqId.current) return;
      setFailed(true); setHasMore(false);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  // Show a full list straight away (the aisle, or everything) so the screen is never empty.
  useEffect(()=>{ runSearch('', '', initialCategory); }, [initialCategory, runSearch]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore || failed) return;
    const id = reqId.current;
    setLoadingMore(true);
    try {
      const rows = await fetchSearchPage(cleanSearch(q), supermarket, category, page + 1);
      if (id !== reqId.current) return;
      setResults(prev => [...prev, ...rows.filter(r => !prev.some(p => p.id === r.id))]);
      setPage(page + 1); setHasMore(rows.length === SEARCH_PAGE);
    } catch {
      if (id === reqId.current) setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, hasMore, failed, q, supermarket, category, page]);

  // Load the next page when the bottom of the list scrolls into view.
  useEffect(()=>{
    const el = sentinel.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(entries => { if (entries[0].isIntersecting) loadMore(); }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore]);

  function handleQ(v) {
    setQ(v);
    clearTimeout(debounce.current);
    debounce.current = setTimeout(()=>runSearch(v, supermarket, category), 150);
  }

  function handleFilter(sup, cat) {
    clearTimeout(debounce.current);
    setSupermarket(sup); setCategory(cat);
    runSearch(q, sup, cat);
  }

  const heading = q ? `Results for “${q.trim()}”` : category ? category : 'All products';

  return (
    <div className="screen">
      <div className="screen-head">
        <h2 style={{fontSize:22,fontWeight:800,marginBottom:12}}>Search</h2>
        <div className="search-wrap">
          <SearchIco/>
          <input type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off"
            placeholder="Product name or brand…" value={q} onChange={e=>handleQ(e.target.value)}/>
          {q && <button className="search-clear" aria-label="Clear search" onClick={()=>handleQ('')}>×</button>}
        </div>
        <div className="chip-row" style={{marginTop:10}}>
          <button className={`chip${!supermarket&&!category?' active':''}`} onClick={()=>handleFilter('','')}>All</button>
          {SUPERMARKETS.map(s=>(
            <button key={s} className={`chip${supermarket===s?' active':''}`}
              onClick={()=>handleFilter(supermarket===s?'':s,category)}>{s}</button>
          ))}
        </div>
        <div className="chip-row">
          {CATEGORIES.map(c=>(
            <button key={c.name} className={`chip chip-icon${category===c.name?' active':''}`}
              onClick={()=>handleFilter(supermarket,category===c.name?'':c.name)}>
              <CategoryIcon category={c.name} size={20}/> {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="list-head">
        <span>{heading}</span>
        {loading && results.length>0 && <span className="mini-spinner" aria-label="Loading"/>}
      </div>

      <div style={{padding:'0 0 8px',opacity:loading&&results.length>0?.55:1,transition:'opacity .15s'}}>
        {loading && results.length===0 ? [1,2,3,4].map(i=><SkeletonProductCard key={i}/>) : (
          results.length===0 ? (
            <div className="empty">
              <CategoryIcon category={category||'Other'} size={64}/>
              <div style={{fontWeight:700,margin:'12px 0 4px'}}>{failed ? 'Search is having a moment' : 'No results found'}</div>
              <div style={{fontSize:14}}>{failed
                ? 'Check your connection and try again.'
                : supermarket && !q
                  ? `Nobody has tagged anything from ${supermarket} yet. Clear the store filter to see everything.`
                  : 'Try a brand or product name, or scan the barcode.'}</div>
              {failed && <button className="btn btn-secondary" style={{marginTop:16}} onClick={()=>runSearch(q,supermarket,category)}>Try again</button>}
            </div>
          ) : results.map(p=><ProductCard key={p.id} product={p} onClick={onProduct}/>)
        )}
        <div ref={sentinel} style={{height:1}}/>
        {loadingMore && <SkeletonProductCard/>}
        {!loading && !hasMore && results.length>SEARCH_PAGE && <div className="list-end">That's everything</div>}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// SCAN SCREEN
// ══════════════════════════════════════════════════════════════
function ScanScreen({ onClose, onProduct, onReceipt }) {
  const [status, setStatus]       = useState('Initialising camera…');
  const [error, setError]         = useState('');
  const [found, setFound]         = useState(null);
  const [manual, setManual]       = useState(false);
  const [detected, setDetected]   = useState(false);   // green flash when code read
  const [scannedCode, setScannedCode] = useState('');  // show code under viewfinder
  const [lookingUp, setLookingUp] = useState(false);   // spinner state
  const [form, setForm]           = useState({ name:'', brand:'', supermarket:'', category:'', barcode:'' });
  const [saving, setSaving]       = useState(false);
  const videoRef  = useRef(null);
  const readerRef = useRef(null);
  const { showToast } = useContext(ToastCtx);

  useEffect(()=>{
    let cancelled = false;
    // Hard failsafe — if nothing resolves in 18s, go to manual
    const hardTimeout = setTimeout(()=>{
      if (!cancelled) { cancelled = true; setManual(true); }
    }, 18000);

    // ── Shared handler: called with barcode string once detected ─────────────
    async function handleCode(code) {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(hardTimeout);
      setDetected(true);
      setScannedCode(code);
      setStatus('');
      setLookingUp(true);
      try {
        if (HAS_API) {
          const controller = new AbortController();
          const timer = setTimeout(()=>controller.abort(), 10000);
          try {
            const res = await fetch(`${API_URL}/product/${code}`, { signal: controller.signal });
            clearTimeout(timer);
            if (res.ok) {
              const p = await res.json();
              setLookingUp(false);
              setFound({ ...p, avg_taste:p.avg_taste??0, avg_value:p.avg_value??0, avg_quality:p.avg_quality??0 });
              return;
            }
          } catch { clearTimeout(timer); }
        }
        if (!IS_DEMO) {
          try {
            const { data } = await Promise.race([
              supabase.rpc('product_by_barcode', { p_code: code }).maybeSingle(),
              new Promise((_,r)=>setTimeout(()=>r(new Error('t')),2000)),
            ]);
            if (data) { setLookingUp(false); setFound({ ...data, avg_taste:data.avg_taste??0, avg_value:data.avg_value??0, avg_quality:data.avg_quality??0, review_count:data.review_count??0 }); return; }
          } catch { /* continue */ }
        }
        const controller = new AbortController();
        const offTimer = setTimeout(()=>controller.abort(), 8000);
        try {
          const res  = await fetch(`${OFF_BASE}/${code}.json`, { signal: controller.signal });
          clearTimeout(offTimer);
          const data = await res.json();
          if (data.status === 1 && data.product) {
            const p = { id:code, barcode:code, name:data.product.product_name||data.product.abbreviated_product_name||'Unknown', brand:data.product.brands||'', category:data.product.categories_tags?.[0]?.replace('en:','')||'Other', supermarket:'', image_url:data.product.image_front_url||null, avg_taste:0, avg_value:0, avg_quality:0, review_count:0, ai_summary:null };
            if (!IS_DEMO) supabase.from('products').insert({ barcode:p.barcode, name:p.name, brand:p.brand, category:p.category, image_url:p.image_url }).then(()=>{}, ()=>{});
            setLookingUp(false); setFound(p); return;
          }
        } catch { clearTimeout(offTimer); }
      } catch { /* fall through */ }
      setLookingUp(false);
      setForm(f=>({...f, barcode:code}));
      setManual(true);
    }

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (cancelled) { stream.getTracks().forEach(t=>t.stop()); return; }
        videoRef.current.srcObject = stream;
        videoRef.current.play();
        readerRef.current = { stream };
        setStatus('Point camera at a barcode');

        if ('BarcodeDetector' in window) {
          // ── Native BarcodeDetector (Android Chrome — very fast) ───────────
          const detector = new window.BarcodeDetector({
            formats: ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf','qr_code'],
          });
          const tick = async () => {
            if (cancelled) return;
            try {
              const results = await detector.detect(videoRef.current);
              if (results.length > 0) { await handleCode(results[0].rawValue); return; }
            } catch { /* frame not ready */ }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        } else {
          // ── ZXing fallback (iOS Safari, older browsers) ───────────────────
          // We grab frames ourselves and try each one at 0°, 90°, 180° and 270°,
          // so the barcode can be sideways or upside down.
          const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
            import('@zxing/browser'), import('@zxing/library'),
          ]);
          const hints = new Map();
          hints.set(DecodeHintType.TRY_HARDER, true);
          hints.set(DecodeHintType.POSSIBLE_FORMATS, [
            BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128,
          ]);
          const reader = new BrowserMultiFormatReader(hints);
          readerRef.current = { stream, reader };
          const frame = document.createElement('canvas');
          const turned = document.createElement('canvas');
          // 180° is already covered by TRY_HARDER, so cycle straight, sideways and the two diagonals.
          const angles = [0, 90, 45, 135];
          let attempt = 0;
          const tryFrame = async () => {
            if (cancelled) return;
            const v = videoRef.current;
            if (v && v.videoWidth) {
              // scale the frame down to ~960px wide: plenty for a barcode, much faster to decode
              const s = Math.min(1, 960 / v.videoWidth);
              const w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
              frame.width = w; frame.height = h;
              frame.getContext('2d').drawImage(v, 0, 0, w, h);
              const angle = angles[attempt++ % angles.length];
              let canvas = frame;
              if (angle) {
                const rad = angle * Math.PI / 180;
                const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
                turned.width = Math.round(w * cos + h * sin); turned.height = Math.round(w * sin + h * cos);
                const ctx = turned.getContext('2d');
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, turned.width, turned.height);
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.translate(turned.width / 2, turned.height / 2);
                ctx.rotate(rad);
                ctx.drawImage(frame, -w / 2, -h / 2);
                canvas = turned;
              }
              try {
                const result = reader.decodeFromCanvas(canvas);
                if (result) { await handleCode(result.getText()); return; }
              } catch { /* nothing found at this angle */ }
            }
            setTimeout(tryFrame, 60);
          };
          tryFrame();
        }
      } catch(e) {
        clearTimeout(hardTimeout);
        const msg = e?.message || '';
        if (msg.includes('Permission') || msg.includes('NotAllowed') || msg.includes('permission')) {
          setError('Camera access denied. Please allow camera access in your browser settings.');
        } else {
          setError('Could not start camera. Try adding the product manually.');
        }
      }
    }
    start();
    return () => {
      cancelled = true;
      clearTimeout(hardTimeout);
      try { readerRef.current?.stream?.getTracks().forEach(t=>t.stop()); } catch {}
      try { readerRef.current?.reader?.reset?.(); } catch {}
    };
  }, []);

  async function lookupBarcode() {
    if (!form.barcode.trim()) return;
    setSaving(true);
    try {
      // Try API first, then direct Supabase
      let product = null;
      if (HAS_API) {
        try {
          const res = await Promise.race([
            fetch(`${API_URL}/product/${form.barcode.trim()}`),
            new Promise((_,r) => setTimeout(() => r(new Error('timeout')), 8000)),
          ]);
          if (res.ok) product = await res.json();
        } catch { /* API down: fall back to Supabase below */ }
      }
      if (!product && !IS_DEMO) {
        const { data } = await supabase.from('products').select('*').eq('barcode', form.barcode.trim()).single();
        product = data;
      }
      if (product && !product.error) {
        setFound(product);
        setManual(false);
        return;
      }
    } catch { /* not found — stay on manual form */ }
    setSaving(false);
    showToast('Barcode not found — fill in the details below');
  }

  async function saveManual(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const newP = {
        id: `manual-${Date.now()}`, barcode: form.barcode||null,
        name: form.name, brand: form.brand, supermarket: form.supermarket,
        category: form.category || 'Other', image_url: null,
        avg_taste:0, avg_value:0, avg_quality:0, review_count:0, ai_summary:null,
      };
      if (!IS_DEMO) {
        const { data } = await Promise.race([
          supabase.from('products').insert({
            barcode:newP.barcode||null, name:newP.name, brand:newP.brand,
            supermarket:newP.supermarket||null, category:form.category||null,
            stores: newP.supermarket ? [newP.supermarket] : [],
          }).select().single(),
          new Promise((_,r) => setTimeout(() => r(new Error('timeout')), 8000)),
        ]);
        if (!data) throw new Error('insert failed');
        Object.assign(newP, data);
      }
      showToast('Product added!');
      onProduct(newP);
      onClose();
    } catch {
      showToast('Could not save — please try again');
    } finally {
      setSaving(false);
    }
  }

  // ── Found screen ────────────────────────────────────────────────────────
  if (found) return (
    <div className="scan-overlay" style={{background:'var(--bg)',padding:24}}>
      <CategoryIcon category={found.category} size={72}/>
      <div style={{textAlign:'center'}}>
        <h2 style={{fontSize:22,fontWeight:800}}>{found.name}</h2>
        <p style={{color:'var(--muted)',marginTop:4}}>{found.brand}</p>
        <span className="badge badge-accent" style={{marginTop:8}}>{found.category}</span>
      </div>
      <div style={{display:'flex',flexDirection:'column',gap:12,width:'100%',maxWidth:320}}>
        <button className="btn btn-primary btn-full" style={{height:48}} onClick={()=>{ onProduct(found); onClose(); }}>
          View product page
        </button>
        <button className="btn btn-secondary btn-full" style={{height:48}} onClick={onClose}>Cancel</button>
      </div>
    </div>
  );

  // ── Manual entry screen ─────────────────────────────────────────────────
  if (manual) return (
    <div className="scan-overlay" style={{background:'var(--bg)',justifyContent:'flex-start',overflowY:'auto',padding:24}}>
      <div style={{width:'100%',maxWidth:480}}>
        <button onClick={onClose} style={{marginBottom:16,color:'var(--muted)'}}>
          <BackIco/>
        </button>
        <h2 style={{fontSize:22,fontWeight:800,marginBottom:4}}>Add product manually</h2>
        <p style={{color:'var(--muted)',marginBottom:24,fontSize:14}}>
          {form.barcode
            ? `Barcode ${form.barcode} wasn't found — fill in the details below.`
            : "Couldn't find that product — fill in the details below."}
        </p>
        <form onSubmit={saveManual} style={{display:'flex',flexDirection:'column',gap:12}}>
          <input placeholder="Product name *" value={form.name}
            onChange={e=>setForm(f=>({...f,name:e.target.value}))} required/>
          <input placeholder="Brand" value={form.brand}
            onChange={e=>setForm(f=>({...f,brand:e.target.value}))}/>
          <div style={{display:'flex',gap:8}}>
            <input placeholder="Barcode number" value={form.barcode}
              onChange={e=>setForm(f=>({...f,barcode:e.target.value}))}
              inputMode="numeric" style={{flex:1}}/>
            {form.barcode.trim() && (
              <button type="button" className="btn btn-secondary" style={{flexShrink:0,fontSize:13}}
                onClick={lookupBarcode} disabled={saving}>
                {saving ? '…' : 'Look up'}
              </button>
            )}
          </div>
          <select value={form.supermarket} onChange={e=>setForm(f=>({...f,supermarket:e.target.value}))}>
            <option value="">Supermarket (optional)</option>
            {SUPERMARKETS.map(s=><option key={s}>{s}</option>)}
          </select>
          <select value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}>
            <option value="">Category (optional)</option>
            {CATEGORIES.map(c=><option key={c.name}>{c.name}</option>)}
          </select>
          <button type="submit" className="btn btn-primary btn-full" style={{height:48,marginTop:8}} disabled={saving}>
            {saving ? 'Saving…' : 'Add product'}
          </button>
        </form>
      </div>
    </div>
  );

  // ── Camera view ─────────────────────────────────────────────────────────
  return (
    <div className="scan-overlay">
      <button onClick={onClose} style={{position:'absolute',top:48,left:24,color:'#fff',padding:8}}>
        <XIco/>
      </button>
      <p style={{color:'rgba(255,255,255,.6)',fontSize:13,letterSpacing:.5,textTransform:'uppercase'}}>Barcode scanner</p>

      <div style={{position:'relative',width:260,height:260}}>
        <video ref={videoRef}
          style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'cover',borderRadius:12}}
          playsInline muted/>
        <div className={`viewfinder${detected?' vf-detected':''}`} style={{position:'absolute',inset:0,borderRadius:12}}>
          <div className="vf-corner tl"/><div className="vf-corner tr"/>
          <div className="vf-corner bl"/><div className="vf-corner br"/>
          {!error && !detected && <div className="scan-line"/>}
        </div>
      </div>

      {/* Status area below viewfinder */}
      {error ? (
        <div style={{padding:'16px 24px',background:'rgba(255,255,255,.1)',borderRadius:12,maxWidth:300,textAlign:'center'}}>
          <p style={{color:'#fff',fontSize:14,marginBottom:12}}>{error}</p>
          <button className="btn btn-secondary btn-sm" onClick={()=>setManual(true)}>Add manually instead</button>
        </div>
      ) : lookingUp ? (
        <div style={{textAlign:'center'}}>
          <p style={{color:'#22c55e',fontSize:16,fontWeight:700,letterSpacing:.3}}>
            ✓ BARCODE DETECTED
          </p>
          <p style={{color:'rgba(255,255,255,.5)',fontSize:12,marginTop:4,fontFamily:'monospace'}}>{scannedCode}</p>
          <p style={{color:'rgba(255,255,255,.7)',fontSize:13,marginTop:8}}>Looking up product…</p>
        </div>
      ) : (
        <p style={{color:'rgba(255,255,255,.85)',fontSize:15,fontWeight:500,textAlign:'center',maxWidth:260}}>
          {status}
        </p>
      )}

      {!lookingUp && (
        <div style={{display:'flex',gap:8,flexWrap:'wrap',justifyContent:'center'}}>
          <button className="btn btn-secondary btn-sm" onClick={()=>setManual(true)}>
            Add product manually
          </button>
          {onReceipt && <button className="btn btn-secondary btn-sm" onClick={onReceipt}>Scan a receipt instead</button>}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// REVIEW FORM
// ══════════════════════════════════════════════════════════════
function ReviewForm({ product, onClose, onSubmitted }) {
  const { user } = useContext(AuthCtx);
  const { showToast } = useContext(ToastCtx);
  const [taste,   setTaste]   = useState(0);
  const [value,   setValue]   = useState(0);
  const [quality, setQuality] = useState(0);
  const [buyAgain, setBuyAgain] = useState(null);
  const [attrKeys, setAttrKeys] = useState(() => attributesFor(product.category));
  const [attrs,   setAttrs]   = useState({});
  const [showMoreAttrs, setShowMoreAttrs] = useState(false);
  const [store,   setStore]   = useState(product._receipt?.store || product.stores?.[0] || product.supermarket || '');
  const [price,   setPrice]   = useState(product._receipt?.price ? product._receipt.price.toFixed(2) : '');
  const [tags,    setTags]    = useState([]);
  const [text,    setText]    = useState('');
  const [anon,    setAnon]    = useState(false);
  const [saving,  setSaving]  = useState(false);

  const ready = taste && value && quality;
  const extraAttrs = Object.keys(ATTRIBUTES).filter(k => !attrKeys.includes(k));

  function setAttr(k, v) {
    setAttrs(prev => { const n = { ...prev }; if (v === null) delete n[k]; else n[k] = v; return n; });
  }
  function toggleTag(t) { setTags(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]); }

  async function submit(e) {
    e.preventDefault();
    if (!ready) { showToast('Please rate taste, value and quality'); return; }
    const priceNum = price.trim() === '' ? null : Number(price);
    if (priceNum != null && (Number.isNaN(priceNum) || priceNum < 0)) { showToast('Price looks wrong'); return; }
    setSaving(true);
    const row = {
      product_id:      product.id,
      user_id:         anon ? null : user?.id,
      taste_rating:    taste,
      value_rating:    value,
      quality_rating:  quality,
      text:            text.trim(),
      is_anonymous:    anon,
      attributes:      attrs,
      would_buy_again: buyAgain,
      store:           store || null,
      price_paid:      priceNum,
      tags,
    };
    if (!IS_DEMO) {
      const { error } = await supabase.from('reviews').insert(row);
      if (error) { showToast(error.code==='P0001' ? error.message : 'Could not save review — please try again'); setSaving(false); return; }
    }
    setSaving(false);
    showToast('Review posted, thanks!');
    onSubmitted?.({
      ...row, id: `r-${Date.now()}`, created_at: new Date().toISOString(),
      display_name: anon ? 'Anonymous' : (user?.display_name || 'You'),
      initials: anon ? null : (user?.initials || user?.display_name?.slice(0,2)),
    });
    onClose();
  }

  // Portal to <body>: the product sheet's transform would otherwise trap this "fixed" modal inside it.
  return createPortal(
    <div className="modal-backdrop" style={{zIndex:300}} onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal-sheet">
        <div className="modal-handle"/>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16}}>
          <h2 style={{fontSize:20,fontWeight:800}}>Review</h2>
          <button onClick={onClose} aria-label="Close"><XIco/></button>
        </div>

        <div style={{display:'flex',gap:12,alignItems:'center',padding:10,background:'var(--surface2)',borderRadius:12,marginBottom:20}}>
          <div style={{width:48,height:48,borderRadius:8,overflow:'hidden',background:'#fff',flexShrink:0}}>
            <ProductImage product={product} emojiSize={24}/>
          </div>
          <div style={{minWidth:0}}>
            <div style={{fontWeight:700,lineHeight:1.3}}>{product.name}</div>
            <div style={{fontSize:13,color:'var(--muted)'}}>{[product.brand, product.category].filter(Boolean).join(' · ')}</div>
          </div>
        </div>

        <form onSubmit={submit} style={{display:'flex',flexDirection:'column',gap:22}}>
          <div>
            <div className="field-label">Your rating</div>
            <div style={{display:'flex',flexDirection:'column',gap:10}}>
              <StarPicker label="Taste" value={taste} onChange={setTaste}/>
              <StarPicker label="Value for money" value={value} onChange={setValue}/>
              <StarPicker label="Quality" value={quality} onChange={setQuality}/>
            </div>
          </div>

          <div>
            <div className="field-label">Would you buy it again?</div>
            <div className="pill-toggle">
              <button type="button" className={buyAgain===true?'on-yes':''} onClick={()=>setBuyAgain(buyAgain===true?null:true)}>Yes</button>
              <button type="button" className={buyAgain===false?'on-no':''} onClick={()=>setBuyAgain(buyAgain===false?null:false)}>No</button>
            </div>
          </div>

          <div>
            <div className="field-label">Taste profile <span style={{textTransform:'none',fontWeight:400,letterSpacing:0}}>· slide or skip</span></div>
            <div style={{display:'flex',flexDirection:'column',gap:10}}>
              {attrKeys.map(k=>(
                <AttributeSlider key={k} attrKey={k} value={attrs[k] ?? null} onChange={v=>setAttr(k,v)}
                  onRemove={attributesFor(product.category).includes(k) ? null : ()=>{ setAttr(k,null); setAttrKeys(prev=>prev.filter(x=>x!==k)); }}/>
              ))}
            </div>
            {extraAttrs.length > 0 && (
              showMoreAttrs ? (
                <div className="chip-row" style={{flexWrap:'wrap',marginTop:10}}>
                  {extraAttrs.map(k=>(
                    <button type="button" key={k} className="chip" onClick={()=>{ setAttrKeys(prev=>[...prev,k]); setShowMoreAttrs(false); }}>
                      + {ATTRIBUTES[k].label}
                    </button>
                  ))}
                </div>
              ) : (
                <button type="button" className="btn btn-ghost btn-sm" style={{marginTop:6,paddingLeft:0}}
                  onClick={()=>setShowMoreAttrs(true)}>+ Rate something else</button>
              )
            )}
          </div>

          <div>
            <div className="field-label">Quick tags</div>
            <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
              {TAGS.map(t=>(
                <button type="button" key={t} className={`chip${tags.includes(t)?' active':''}`} onClick={()=>toggleTag(t)}>{t}</button>
              ))}
            </div>
          </div>

          <div>
            <div className="field-label">Where & how much <span style={{textTransform:'none',fontWeight:400,letterSpacing:0}}>· optional</span></div>
            <div className="chip-row" style={{flexWrap:'wrap'}}>
              {SUPERMARKETS.map(s=>(
                <button type="button" key={s} className={`chip${store===s?' active':''}`} onClick={()=>setStore(store===s?'':s)}>{s}</button>
              ))}
            </div>
            <div style={{position:'relative',marginTop:8,maxWidth:160}}>
              <span style={{position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--muted)'}}>£</span>
              <input inputMode="decimal" placeholder="Price paid" value={price}
                onChange={e=>setPrice(e.target.value.replace(/[^0-9.]/g,'').slice(0,7))} style={{paddingLeft:26}}/>
            </div>
          </div>

          <div>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:6}}>
              <span className="field-label" style={{marginBottom:0}}>Anything else? <span style={{textTransform:'none',fontWeight:400,letterSpacing:0}}>· optional</span></span>
              <span style={{fontSize:13,color:text.length>480?'var(--danger)':'var(--muted)'}}>{text.length}/500</span>
            </div>
            <textarea value={text} onChange={e=>setText(e.target.value.slice(0,500))}
              placeholder="What stood out? Other shoppers will thank you."
              rows={3} style={{resize:'vertical'}}/>
          </div>

          <label style={{display:'flex',alignItems:'center',justifyContent:'space-between',cursor:'pointer'}}>
            <div>
              <div style={{fontWeight:600,fontSize:14}}>Post anonymously</div>
              <div style={{fontSize:13,color:'var(--muted)'}}>Your name won't appear on this review</div>
            </div>
            <Toggle checked={anon} onChange={setAnon}/>
          </label>

          <button type="submit" className="btn btn-primary btn-full" style={{height:50,position:'sticky',bottom:0,zIndex:5,boxShadow:'0 -8px 16px var(--surface)'}} disabled={saving||!ready}>
            {saving ? 'Posting…' : ready ? 'Post review' : 'Rate taste, value & quality to post'}
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}

// ══════════════════════════════════════════════════════════════
// PRODUCT PAGE
// ══════════════════════════════════════════════════════════════
function ProductPage({ product: initialProduct, onClose, onCompare }) {
  const { user }       = useContext(AuthCtx);
  const { showToast }  = useContext(ToastCtx);
  const { addToList, removeFromList, isInList } = useContext(ShopListCtx);
  const [product, setProduct]   = useState(initialProduct);
  const [reviews, setReviews]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const inList = isInList(initialProduct.id);

  const overall = Number(product.score) || avg(Number(product.avg_taste)||0, Number(product.avg_value)||0, Number(product.avg_quality)||0);
  const reviewCount = Math.max(product.review_count||0, reviews.length);
  // Until the DB aggregates arrive, fold in any reviews loaded on this page.
  const attrStats = useMemo(()=>{
    if (product.attribute_stats && Object.keys(product.attribute_stats).length) return product.attribute_stats;
    const out = {};
    reviews.forEach(r=>Object.entries(r.attributes||{}).forEach(([k,v])=>{
      if (typeof v!=='number') return;
      const s = out[k] ||= { n:0, sum:0, dist:[0,0,0,0,0] };
      s.n++; s.sum+=v; s.dist[Math.round(v)+2]++;
    }));
    Object.values(out).forEach(s=>{ s.avg = s.sum/s.n; });
    return out;
  },[product.attribute_stats, reviews]);
  const buyAgainPct = useMemo(()=>{
    if (product.buy_again_pct!=null) return product.buy_again_pct;
    const answered = reviews.filter(r=>r.would_buy_again!=null);
    return answered.length ? Math.round(100*answered.filter(r=>r.would_buy_again).length/answered.length) : null;
  },[product.buy_again_pct, reviews]);
  const topTags = useMemo(()=>{
    if (product.top_tags?.length) return product.top_tags;
    const c = {}; reviews.forEach(r=>(r.tags||[]).forEach(t=>{ c[t]=(c[t]||0)+1; }));
    return Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([t])=>t);
  },[product.top_tags, reviews]);

  useEffect(()=>{
    async function load(){
      setLoading(true);
      if(IS_DEMO){
        await new Promise(r=>setTimeout(r,600));
        const r = MOCK_REVIEWS.filter(r=>r.product_id===product.id);
        setReviews(r);
        setLoading(false);
        // AI summary
        if(r.length>=3 && !product.ai_summary){
          setAiLoading(true);
          await new Promise(r=>setTimeout(r,1500));
          setProduct(p=>({...p, ai_summary:'A solid product with broadly positive reviews across taste, value, and quality. Consistent feedback highlights strong flavour and good value for money.'}));
          setAiLoading(false);
        }
        return;
      }
      // Refresh the product row so aggregates (taste profile etc.) are current.
      supabase.from('products').select('*').eq('id', product.id).single()
        .then(({ data }) => { if (data) setProduct(p => ({ ...p, ...data })); }, () => {});
      try{
        const { data } = await supabase.from('reviews')
          .select('*, users(display_name,avatar_url)')
          .eq('product_id', product.id)
          .order('created_at',{ascending:false});
        setReviews(data||[]);
        if((data||[]).length>=3 && !product.ai_summary){
          generateAISummary(data||[]);
        }
      }catch{ }
      setLoading(false);
    }
    load();
  },[product.id]);

  async function generateAISummary(revs){
    const texts = revs.filter(r=>r.text).map(r=>r.text).join('\n\n');
    if(!texts || ANTHROPIC_API_KEY==='YOUR_ANTHROPIC_API_KEY') return;
    setAiLoading(true);
    try{
      const res = await fetch('https://api.anthropic.com/v1/messages',{
        method:'POST',
        headers:{
          'x-api-key': ANTHROPIC_API_KEY,
          'anthropic-version':'2023-06-01',
          'content-type':'application/json',
          'anthropic-dangerous-direct-browser-access':'true',
        },
        body: JSON.stringify({
          model:'claude-sonnet-4-20250514',
          max_tokens:200,
          system:'You summarise supermarket product reviews. Be concise, direct, and honest.',
          messages:[{role:'user',content:`Summarise these reviews in 2-3 sentences covering taste, value for money, and quality. No bullet points.\n\n${texts}`}],
        }),
      });
      const data = await res.json();
      const summary = data.content?.[0]?.text;
      if(summary){
        setProduct(p=>({...p,ai_summary:summary}));
        if(!IS_DEMO) await supabase.from('products').update({ai_summary:summary,ai_summary_updated_at:new Date().toISOString()}).eq('id',product.id);
      }
    }catch{ }
    setAiLoading(false);
  }

  function toggleList(){
    if(inList){
      removeFromList(product.id);
      showToast('Removed from shopping list');
    } else {
      addToList(product);
      showToast('Added to shopping list ✓');
    }
  }

  const [followingIds, setFollowingIds] = useState(IS_DEMO ? ['u2','u3','u4'] : []);
  useEffect(()=>{
    if (IS_DEMO || !user?.id) return;
    supabase.from('follows').select('following_id').eq('follower_id', user.id)
      .then(({ data }) => setFollowingIds((data||[]).map(f=>f.following_id)), ()=>{});
  },[user?.id]);
  const friendReviews = useMemo(()=>
    reviews.filter(r=>r.user_id && followingIds.includes(r.user_id)), [reviews, followingIds]);

  return (
    <div className="modal-backdrop" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal-sheet tall" style={{paddingLeft:0,paddingRight:0,paddingTop:0}}>
        {/* Back button stays pinned to the top while the page scrolls */}
        <div className="sheet-back">
          <button onClick={onClose} aria-label="Back"><BackIco/></button>
        </div>
        {/* Hero */}
        <div style={{position:'relative'}}>
          <div style={{height:220}}>
            <ProductImage product={product} emojiSize={80} className="product-hero"/>
          </div>
        </div>

        <div style={{padding:'20px 20px 0'}}>
          {/* Title row */}
          <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:12,marginBottom:12}}>
            <div>
              <h1 style={{fontSize:22,fontWeight:800,lineHeight:1.2}}>{product.name}</h1>
              <p style={{color:'var(--muted)',marginTop:4,fontSize:14}}>{product.brand}</p>
              <div style={{display:'flex',gap:6,marginTop:8,flexWrap:'wrap'}}>
                {product.category&&<span className="badge" style={{background:'var(--surface2)',color:'var(--muted)'}}><CategoryIcon category={product.category} size={16} plain/> {product.category}</span>}
                {(product.stores||[]).map(s=><span key={s} className="badge badge-accent">{s}</span>)}
              </div>
            </div>
            <div style={{textAlign:'center',flexShrink:0}}>
              <ScoreBadge value={reviewCount>0?overall:0} size="lg"/>
              <div style={{fontSize:12,color:'var(--muted)',marginTop:4}}>{reviewCount} review{reviewCount===1?'':'s'}</div>
            </div>
          </div>

          {reviewCount>0 && (
            <div className="stat-row">
              {buyAgainPct!=null && <div className="stat"><b style={{color:buyAgainPct>=60?'var(--success)':'var(--text)'}}>{buyAgainPct}%</b><span>would buy again</span></div>}
              {product.avg_price>0 && <div className="stat"><b>£{Number(product.avg_price).toFixed(2)}</b><span>average price paid</span></div>}
            </div>
          )}

          {topTags.length>0 && (
            <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:16}}>
              {topTags.map(t=><span key={t} className="badge badge-accent">{t}</span>)}
            </div>
          )}

          {/* Rating breakdown */}
          {reviewCount>0 ? (
            <div style={{background:'var(--surface2)',borderRadius:12,padding:14,marginBottom:16}}>
              <RatingBar label="Taste"   value={Number(product.avg_taste)||0}/>
              <RatingBar label="Value"   value={Number(product.avg_value)||0}/>
              <RatingBar label="Quality" value={Number(product.avg_quality)||0}/>
            </div>
          ) : (
            <div style={{background:'var(--accent-light)',borderRadius:12,padding:16,marginBottom:16,textAlign:'center'}}>
              <div style={{fontWeight:700,marginBottom:4}}>No reviews yet</div>
              <div style={{fontSize:14,color:'var(--muted)',marginBottom:12}}>Tried it? It takes about 20 seconds.</div>
              <button className="btn btn-primary" onClick={()=>setShowReview(true)}>Be the first to review</button>
            </div>
          )}

          {/* Taste profile */}
          {Object.keys(attrStats).length>0 && (
            <div style={{marginBottom:20}}>
              <h3 style={{fontWeight:700,marginBottom:12}}>Taste profile</h3>
              <TasteProfile stats={attrStats}/>
            </div>
          )}

          {/* AI Summary */}
          {(product.ai_summary||aiLoading) && (
            <div style={{background:'var(--accent-light)',borderRadius:12,padding:14,marginBottom:16}}>
              <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:8}}>
                
                <span style={{fontSize:13,fontWeight:700,color:'var(--accent)'}}>AI Summary</span>
                {aiLoading&&<span style={{fontSize:12,color:'var(--muted)'}}>Generating…</span>}
              </div>
              {aiLoading
                ? <div className="skeleton" style={{height:52}}/>
                : <p style={{fontSize:14,lineHeight:1.6,color:'var(--text)'}}>{product.ai_summary}</p>}
            </div>
          )}

          {/* Action buttons */}
          <div style={{display:'flex',gap:8,marginBottom:20}}>
            <button className={`btn btn-full${inList?' btn-success':' btn-secondary'}`}
              style={{flex:1,background:inList?'var(--success)':undefined,color:inList?'#fff':undefined}}
              onClick={toggleList}>
              {inList?<CheckIco/>:<PlusIco/>} {inList?'In list':'Add to list'}
            </button>
            <button className="btn btn-secondary" style={{flex:1}} onClick={()=>onCompare(product)}>
              <CompareIco/> Compare
            </button>
          </div>

          {/* Friends' takes */}
          {friendReviews.length>0&&(
            <>
              <h3 style={{fontWeight:700,marginBottom:12}}>What your friends think</h3>
              {friendReviews.map(r=><ReviewCard key={r.id} review={r} compact/>)}
              <div className="divider"/>
            </>
          )}

          {/* All reviews */}
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
            <h3 style={{fontWeight:700}}>All reviews ({loading?'…':reviews.length})</h3>
            <button className="btn btn-primary btn-sm" onClick={()=>setShowReview(true)}>Write a review</button>
          </div>

          {loading ? [1,2].map(i=>(
            <div key={i} style={{padding:'14px 0',borderBottom:'1px solid var(--border)'}}>
              <div style={{display:'flex',gap:10,marginBottom:10}}>
                <div className="skeleton" style={{width:32,height:32,borderRadius:'50%'}}/>
                <div style={{flex:1}}><div className="skeleton" style={{height:13,width:'40%',marginBottom:6}}/><div className="skeleton" style={{height:11,width:'20%'}}/></div>
              </div>
              <div className="skeleton" style={{height:40}}/>
            </div>
          )) : reviews.length===0 ? (
            <div style={{textAlign:'center',padding:'32px 0',color:'var(--muted)'}}>
              <CategoryIcon category={product.category} size={56} style={{margin:'0 auto 8px'}}/>
              <div style={{fontWeight:600}}>No reviews yet</div>
              <div style={{fontSize:14,marginTop:4}}>Be the first to taste it!</div>
            </div>
          ) : reviews.map(r=><ReviewCard key={r.id} review={r}/>)}

          <OffCredit product={product}/>
          <div style={{height:32}}/>
        </div>

        {showReview&&(
          <ReviewForm product={product} onClose={()=>setShowReview(false)}
            onSubmitted={r=>{
              setReviews(prev=>[r,...prev]);
              if(!IS_DEMO) setTimeout(()=>{
                supabase.from('products').select('*').eq('id',product.id).single()
                  .then(({data})=>{ if(data) setProduct(p=>({...p,...data})); }, ()=>{});
              }, 400);
            }}/>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// COMPARE SCREEN
// ══════════════════════════════════════════════════════════════
// Words that say who makes it or how big it is, not what it is. Stripped so "Tesco Braeburn
// Apples 6 pack" and "Sainsbury's Braeburn Apples" both become "braeburn apples".
const STORE_WORDS = /\b(tesco|finest|sainsbury'?s?|taste the difference|asda|extra special|morrisons|the best|waitrose|no\.? ?1|m ?& ?s|marks (and|&) spencer|aldi|specially selected|everyday essentials|lidl|deluxe|co-?op|irresistible|iceland|ocado|our|the|by)\b/gi;
function coreProductName(p) {
  let s = ` ${p?.name || ''} `.toLowerCase();
  for (const w of (p?.brand || '').toLowerCase().split(/[\s,]+/).filter(w => w.length > 2)) {
    s = s.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), ' ');
  }
  s = s.replace(STORE_WORDS, ' ')
       .replace(/\b\d+(\.\d+)?\s*(g|kg|ml|l|cl|x|pk|pack|s)?\b/g, ' ')
       .replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.split(' ').filter(Boolean).slice(-3).join(' ');
}

function useProductSearch(query, limit = 8) {
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  useEffect(()=>{
    const q = cleanSearch(query);
    if (q.length < 2) { setResults([]); setSearching(false); return; }
    let live = true;
    setSearching(true);
    const t = setTimeout(()=>{
      fetchSearchPage(q, '', '', 0)
        .then(rows => { if (live) setResults(rows.slice(0, limit)); }, () => { if (live) setResults([]); })
        .finally(() => { if (live) setSearching(false); });
    }, 150);
    return () => { live = false; clearTimeout(t); };
  }, [query, limit]);
  return { results, searching };
}

function CompareScreen({ focusProduct }) {
  const [tab,   setTab]   = useState('supermarkets'); // supermarkets | similar
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(focusProduct||null);
  const [alternatives, setAlternatives] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [loadingCmp, setLoadingCmp] = useState(false);
  const { results: searchResults, searching } = useProductSearch(query, 6);
  const { navigate } = useContext(NavCtx);

  useEffect(()=>{ if(focusProduct) setSelected(focusProduct); },[focusProduct]);

  useEffect(()=>{
    if (!selected) { setAlternatives([]); setSimilar([]); return; }
    let live = true;
    setLoadingCmp(true);
    const core = coreProductName(selected);
    const byScore = (a,b) => (Number(b.score)||0) - (Number(a.score)||0) || (b.review_count||0) - (a.review_count||0);
    Promise.allSettled([
      core ? fetchSearchPage(core, '', selected.category || '', 0) : Promise.resolve([]),
      fetchSearchPage('', '', selected.category || '', 0),
    ]).then(([alt, sim]) => {
      if (!live) return;
      const a = alt.status==='fulfilled' ? alt.value.filter(p=>p.id!==selected.id) : [];
      setAlternatives([selected, ...a].slice(0, 20).sort(byScore));
      const s = sim.status==='fulfilled' ? sim.value.filter(p=>p.id!==selected.id && !a.some(x=>x.id===p.id)) : [];
      setSimilar(s.slice(0, 20).sort(byScore));
      setLoadingCmp(false);
    });
    return () => { live = false; };
  }, [selected]);

  const list = tab==='supermarkets' ? alternatives : similar;
  const rated = list.filter(p=>p.review_count>0);
  const bestValue = rated.reduce((b,p)=>(!b||Number(p.avg_value)>Number(b.avg_value))?p:b, null);
  const bestRated = rated.reduce((b,p)=>(!b||Number(p.score)>Number(b.score))?p:b, null);

  return (
    <div className="screen">
      <div className="screen-head" style={{position:'sticky'}}>
        <h2 style={{fontSize:22,fontWeight:800,marginBottom:12}}>Compare</h2>
        <div className="search-wrap">
          <SearchIco/>
          <input type="search" autoComplete="off" placeholder="Search for a product to compare…" value={query} onChange={e=>setQuery(e.target.value)}/>
          {query && <button className="search-clear" aria-label="Clear search" onClick={()=>setQuery('')}>×</button>}
        </div>
        {query.trim().length>=2 && (
          <div className="dropdown">
            {searchResults.length===0 ? (
              <div style={{padding:'12px 14px',fontSize:14,color:'var(--muted)'}}>{searching ? 'Searching…' : 'No matches'}</div>
            ) : searchResults.map(p=>(
              <button key={p.id} className="dropdown-row" onClick={()=>{ setSelected(p); setQuery(''); setTab('supermarkets'); }}>
                <div style={{width:40,height:40,borderRadius:8,overflow:'hidden',flexShrink:0}}><ProductImage product={p} emojiSize={18}/></div>
                <div style={{minWidth:0}}>
                  <div style={{fontWeight:600,fontSize:14,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{p.name}</div>
                  <div style={{fontSize:12,color:'var(--muted)'}}>{p.brand}{p.category?` · ${p.category}`:''}</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {!selected ? (
        <div style={{textAlign:'center',padding:'64px 24px',color:'var(--muted)'}}>
          <div style={{color:'var(--accent)',marginBottom:16,display:'flex',justifyContent:'center',transform:'scale(2.4)',height:56,alignItems:'center'}}><CompareIco/></div>
          <div style={{fontWeight:700,fontSize:18,marginBottom:8}}>Compare products</div>
          <div style={{fontSize:14}}>Search for a product above, or tap Compare on any product page. We'll line it up against the same thing from other brands and supermarkets.</div>
        </div>
      ) : (
        <div style={{padding:'16px'}}>
          <div className="card" style={{padding:12,marginBottom:16,display:'flex',gap:12,alignItems:'center'}}>
            <div style={{width:52,height:52,borderRadius:10,overflow:'hidden',flexShrink:0}}><ProductImage product={selected} emojiSize={24}/></div>
            <div style={{minWidth:0}}>
              <div style={{fontWeight:700}}>{selected.name}</div>
              <div style={{fontSize:13,color:'var(--muted)'}}>{selected.brand}{selected.category?` · ${selected.category}`:''}</div>
            </div>
            <button onClick={()=>setSelected(null)} aria-label="Clear" style={{marginLeft:'auto',color:'var(--muted)'}}><XIco/></button>
          </div>

          <div style={{display:'flex',gap:8,marginBottom:16}}>
            {[['supermarkets','Same thing, other shops'],['similar',`More in ${selected.category||'this aisle'}`]].map(([v,l])=>(
              <button key={v} className={`btn btn-sm ${tab===v?'btn-primary':'btn-secondary'}`} onClick={()=>setTab(v)}>{l}</button>
            ))}
          </div>

          {loadingCmp ? [1,2,3].map(i=><SkeletonProductCard key={i}/>) : list.length===0 ? (
            <div className="empty" style={{padding:32}}>
              <div style={{fontSize:14}}>Nothing to compare this with yet.</div>
            </div>
          ) : list.map(p=>{
            const reviewed = p.review_count>0;
            return (
              <div key={p.id} className="card" style={{padding:12,marginBottom:10,cursor:'pointer',outline:p.id===selected.id?'2px solid var(--accent)':'none'}}
                onClick={()=>navigate('product',{product:p})}>
                <div style={{display:'flex',alignItems:'center',gap:12}}>
                  <div style={{width:48,height:48,borderRadius:8,overflow:'hidden',flexShrink:0}}><ProductImage product={p} emojiSize={22}/></div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontWeight:700,fontSize:14}}>{p.name}</div>
                    <div style={{fontSize:12,color:'var(--muted)'}}>{p.brand}{(p.stores||[]).length?` · ${p.stores.join(', ')}`:''}</div>
                    <div style={{display:'flex',gap:6,marginTop:6,flexWrap:'wrap'}}>
                      {p.id===selected.id&&<span className="badge badge-accent">Your pick</span>}
                      {reviewed&&bestRated?.id===p.id&&<span className="badge badge-amber">Best rated</span>}
                      {reviewed&&bestValue?.id===p.id&&<span className="badge badge-success">Best value</span>}
                      {p.avg_price&&<span className="badge" style={{background:'var(--surface2)',color:'var(--muted)'}}>~£{Number(p.avg_price).toFixed(2)}</span>}
                    </div>
                  </div>
                  <div style={{textAlign:'center',flexShrink:0}}>
                    {reviewed ? <ScoreBadge value={Number(p.score)||0}/> : <div style={{fontSize:11,color:'var(--muted)',maxWidth:64}}>No reviews yet</div>}
                  </div>
                </div>
                {reviewed && (
                  <div style={{marginTop:10}}>
                    <RatingBar label="Taste"   value={Number(p.avg_taste)||0}/>
                    <RatingBar label="Value"   value={Number(p.avg_value)||0}/>
                    <RatingBar label="Quality" value={Number(p.avg_quality)||0}/>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// SHOPPING LIST SCREEN
// ══════════════════════════════════════════════════════════════
function ShoppingListScreen() {
  const { showToast }                           = useContext(ToastCtx);
  const { items, setItems, toggleCheck,
          toggleFavourite, clearChecked,
          addManualItem }                        = useContext(ShopListCtx);
  const [tab, setTab]             = useState('all');
  const [addInput, setAddInput]   = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [suggestions, setSuggestions]  = useState([]);
  const [searching, setSearching]      = useState(false);
  const inputRef    = useRef(null);
  const debounceRef = useRef(null);

  useEffect(()=>{
    const q = addInput.trim();
    if (!q || q.length < 2) { setSuggestions([]); setSearching(false); return; }

    setSearching(true);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async ()=>{
      try {
        if (IS_DEMO) {
          setSuggestions(UK_PRODUCTS_DB
            .filter(p=>`${p.name} ${p.brand}`.toLowerCase().includes(q.toLowerCase()))
            .slice(0,8));
        } else {
          const rows = await fetchSearchPage(cleanSearch(q), '', '', 0);
          setSuggestions(rows.slice(0, 8));
        }
      } catch { setSuggestions([]); }
      finally { setSearching(false); }
    }, 250);
    return ()=>clearTimeout(debounceRef.current);
  },[addInput]);

  function pickSuggestion(p) {
    addManualItem({ name:p.name, brand:p.brand, category:p.category, supermarket:p.supermarket });
    setAddInput('');
    setShowDropdown(false);
    showToast(`${p.name} added ✓`);
  }

  function addFreeText() {
    if (!addInput.trim()) return;
    addManualItem({ name:addInput.trim(), brand:'', category:'Other', supermarket:'' });
    setAddInput('');
    setShowDropdown(false);
    showToast(`${addInput.trim()} added ✓`);
  }

  const visible = items.filter(i => {
    if (tab === 'favourites') return i.is_favourite;
    return true;
  }).sort((a,b) => tab==='recent' ? new Date(b.created_at)-new Date(a.created_at) : 0);

  const checkedCount = items.filter(i=>i.is_checked).length;

  return (
    <div className="screen">
      <div className="screen-head">
        <h2 style={{fontSize:22,fontWeight:800,marginBottom:12}}>Shopping List</h2>
        <div style={{display:'flex',gap:8}}>
          {[['all','All'],['favourites','Favourites'],['recent','Recent']].map(([v,l])=>(
            <button key={v} className={`chip${tab===v?' active':''}`} onClick={()=>setTab(v)}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{padding:'16px'}}>
        {/* Add item input with autocomplete */}
        <div style={{position:'relative',marginBottom:16}}>
          <div style={{display:'flex',gap:8}}>
            <div style={{flex:1,position:'relative'}}>
              <input
                ref={inputRef}
                placeholder="Search or type a product…"
                value={addInput}
                onChange={e=>{ setAddInput(e.target.value); setShowDropdown(true); }}
                onFocus={()=>setShowDropdown(true)}
                onKeyDown={e=>{ if(e.key==='Enter'){ addFreeText(); } if(e.key==='Escape') setShowDropdown(false); }}
              />
              {showDropdown && (searching || suggestions.length > 0) && addInput.trim().length >= 2 && (
                <div style={{position:'absolute',top:'calc(100% + 4px)',left:0,right:0,background:'var(--surface)',
                  border:'1px solid var(--border)',borderRadius:10,zIndex:50,boxShadow:'var(--shadow-lg)',overflow:'hidden',maxHeight:320,overflowY:'auto'}}>
                  {searching ? (
                    <div style={{padding:'14px 16px',color:'var(--muted)',fontSize:13,display:'flex',alignItems:'center',gap:8}}>
                      <span style={{display:'inline-block',width:14,height:14,border:'2px solid var(--border)',
                        borderTopColor:'var(--accent)',borderRadius:'50%',animation:'spin .6s linear infinite'}}/>
                      Searching…
                    </div>
                  ) : suggestions.map((p,i)=>(
                    <button key={p.id??i} onMouseDown={e=>{ e.preventDefault(); pickSuggestion(p); }}
                      style={{display:'flex',gap:10,padding:'10px 12px',width:'100%',textAlign:'left',
                        background:'none',border:'none',cursor:'pointer',borderBottom:'1px solid var(--border)',
                        alignItems:'center'}}>
                      <CategoryIcon category={p.category} size={29}/>
                      <div style={{minWidth:0}}>
                        <div style={{fontWeight:600,fontSize:13,lineHeight:1.3}}>{p.name}</div>
                        <div style={{fontSize:12,color:'var(--muted)'}}>{[p.brand,p.supermarket].filter(Boolean).join(' · ')}</div>
                      </div>
                    </button>
                  ))}
                  {!searching && addInput.trim() && (
                    <button onMouseDown={e=>{ e.preventDefault(); addFreeText(); }}
                      style={{display:'flex',gap:10,padding:'10px 12px',width:'100%',textAlign:'left',
                        background:'var(--accent-light)',border:'none',cursor:'pointer',alignItems:'center'}}>
                      <PlusIco/>
                      <span style={{fontSize:13,fontWeight:600,color:'var(--accent)'}}>Add "{addInput.trim()}" manually</span>
                    </button>
                  )}
                </div>
              )}
            </div>
            <button className="btn btn-primary" onClick={addFreeText} style={{flexShrink:0}}><PlusIco/></button>
          </div>
        </div>

        {checkedCount>0&&(
          <button className="btn btn-secondary btn-sm" style={{marginBottom:16,width:'100%'}} onClick={()=>{ clearChecked(); showToast('Cleared completed items'); }}>
            <CheckIco/> Clear {checkedCount} completed item{checkedCount!==1?'s':''}
          </button>
        )}

        {visible.length===0 ? (
          <div style={{textAlign:'center',padding:'48px 0',color:'var(--muted)'}}>
            <CategoryIcon category="Other" size={64} style={{margin:'0 auto 12px'}}/>
            <div style={{fontWeight:600,marginBottom:4}}>
              {tab==='favourites' ? 'No favourites yet' : 'Your list is empty'}
            </div>
            <div style={{fontSize:14}}>
              {tab==='favourites' ? 'Tap the heart on any list item to save it.' : 'Search for a product above or add from any product page.'}
            </div>
          </div>
        ) : visible.map(item=>(
          <div key={item.id} className="card" style={{display:'flex',alignItems:'center',gap:12,padding:12,marginBottom:8}}>
            <button onClick={()=>toggleCheck(item.id)}
              style={{width:26,height:26,borderRadius:'50%',border:`2px solid ${item.is_checked?'var(--success)':'var(--border)'}`,
                background:item.is_checked?'var(--success)':'transparent',flexShrink:0,
                display:'flex',alignItems:'center',justifyContent:'center',color:'#fff'}}>
              {item.is_checked&&<CheckIco/>}
            </button>
            <CategoryIcon category={item.product?.category} size={34}/>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontWeight:600,fontSize:14,textDecoration:item.is_checked?'line-through':'none',
                color:item.is_checked?'var(--muted)':'var(--text)',lineHeight:1.3}}>
                {item.product?.name||'Unknown product'}
              </div>
              {(item.product?.brand||item.product?.supermarket) && (
                <div style={{fontSize:12,color:'var(--muted)'}}>
                  {[item.product.brand, item.product.supermarket].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
            <button onClick={()=>toggleFavourite(item.id)}
              style={{color:item.is_favourite?'#e53e3e':'var(--border)',flexShrink:0,background:'none',border:'none',padding:4}}>
              <HeartIco f={item.is_favourite}/>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// PROFILE SCREEN
// ══════════════════════════════════════════════════════════════
function ProfileScreen({ userId, onClose, onProduct }) {
  const { user, signOut } = useContext(AuthCtx);
  const { showToast }     = useContext(ToastCtx);
  const [profileUser, setProfileUser] = useState(null);
  const [loading, setLoading]  = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const isOwnProfile = !userId || userId===user?.id;
  const [notifications, setNotifications] = useState(true);

  useEffect(()=>{
    async function load(){
      setLoading(true);
      await new Promise(r=>setTimeout(r,500));
      const u = isOwnProfile ? (user||MOCK_USERS[0]) : (MOCK_USERS.find(u=>u.id===userId)||MOCK_USERS[1]);
      setProfileUser(u);
      setLoading(false);
    }
    load();
  },[userId, isOwnProfile, user]);

  const userReviews = MOCK_REVIEWS.filter(r=>r.user_id===(userId||user?.id||'u1'));

  async function toggleFollow(){
    if(!user){ showToast('Sign in to follow users'); return; }
    setIsFollowing(v=>!v);
    showToast(isFollowing?`Unfollowed ${profileUser?.display_name}`:`Following ${profileUser?.display_name}!`);
  }

  return (
    <div className="modal-backdrop" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal-sheet tall">
        <div className="modal-handle"/>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:20}}>
          <h2 style={{fontSize:20,fontWeight:800}}>{isOwnProfile?'My Profile':'Profile'}</h2>
          <div style={{display:'flex',gap:8}}>
            {isOwnProfile&&<button onClick={()=>setShowSettings(s=>!s)} style={{color:'var(--muted)'}}><SettingsIco/></button>}
            <button onClick={onClose}><XIco/></button>
          </div>
        </div>

        {loading ? (
          <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:12,padding:'24px 0'}}>
            <div className="skeleton" style={{width:80,height:80,borderRadius:'50%'}}/>
            <div className="skeleton" style={{width:160,height:18}}/>
            <div className="skeleton" style={{width:200,height:14}}/>
          </div>
        ) : (
          <>
            <div style={{display:'flex',flexDirection:'column',alignItems:'center',marginBottom:24}}>
              <Avatar initials={profileUser?.initials||profileUser?.display_name?.slice(0,2)||'?'} size={80} style={{marginBottom:12}}/>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <h3 style={{fontSize:22,fontWeight:800}}>{profileUser?.display_name||'User'}</h3>
                {profileUser?.is_premium&&<span className="badge badge-premium">⭐ Premium</span>}
              </div>
              <div style={{display:'flex',gap:24,marginTop:16}}>
                {[['Reviews',profileUser?.review_count||0],['Followers',profileUser?.followers||0],['Following',profileUser?.following||0]].map(([l,v])=>(
                  <div key={l} style={{textAlign:'center'}}>
                    <div style={{fontSize:20,fontWeight:800}}>{v}</div>
                    <div style={{fontSize:12,color:'var(--muted)'}}>{l}</div>
                  </div>
                ))}
              </div>
              {!isOwnProfile&&(
                <button className={`btn btn-sm ${isFollowing?'btn-secondary':'btn-primary'}`} style={{marginTop:16}}
                  onClick={toggleFollow}>
                  {isFollowing ? 'Following ✓' : '+ Follow'}
                </button>
              )}
            </div>

            {/* Settings panel */}
            {isOwnProfile&&showSettings&&(
              <div style={{background:'var(--surface2)',borderRadius:12,padding:16,marginBottom:20}}>
                <h4 style={{fontWeight:700,marginBottom:14}}>Settings</h4>

                <label style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:14,cursor:'pointer'}}>
                  <div>
                    <div style={{fontWeight:600,fontSize:14}}>Push notifications</div>
                    <div style={{fontSize:13,color:'var(--muted)'}}>When people react to your reviews</div>
                  </div>
                  <Toggle checked={notifications} onChange={setNotifications}/>
                </label>

                <div className="divider" style={{margin:'12px 0'}}/>

                {!profileUser?.is_premium ? (
                  <div style={{background:'linear-gradient(135deg,#4A7FA5,#3d6d91)',borderRadius:10,padding:14,marginBottom:12,color:'#fff'}}>
                    <div style={{fontWeight:700,marginBottom:4}}>Upgrade to Premium</div>
                    <div style={{fontSize:13,opacity:.85,marginBottom:10}}>Unlimited reviews, no banners, premium badge · £2.99/month</div>
                    <button className="btn btn-sm" style={{background:'#fff',color:'var(--accent)',fontWeight:700}}
                      onClick={()=>showToast('Stripe checkout coming soon!')}>Upgrade now</button>
                  </div>
                ) : (
                  <div style={{fontSize:14,color:'var(--muted)',marginBottom:12}}>
                    ⭐ Premium subscriber — thank you!
                    <button className="btn btn-ghost btn-sm" style={{display:'block',marginTop:8,paddingLeft:0}}
                      onClick={()=>showToast('Manage subscription via Stripe portal')}>Manage subscription</button>
                  </div>
                )}

                <div className="divider" style={{margin:'12px 0'}}/>
                <AboutData/>
                <div style={{height:14}}/>
                <button className="btn btn-danger btn-full btn-sm" onClick={()=>{ signOut(); onClose(); }}>
                  Sign out
                </button>
              </div>
            )}

            {/* Reviewed products grid */}
            <h4 style={{fontWeight:700,marginBottom:12}}>
              {isOwnProfile ? 'Your reviews' : `${profileUser?.display_name}'s reviews`} ({userReviews.length})
            </h4>
            {userReviews.length===0 ? (
              <div style={{textAlign:'center',padding:'24px',color:'var(--muted)',fontSize:14}}>
                {isOwnProfile ? "You haven't reviewed anything yet — scan something!" : "No reviews yet."}
              </div>
            ) : (
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:8}}>
                {userReviews.map(r=>{
                  const p = MOCK_PRODUCTS.find(p=>p.id===r.product_id);
                  if(!p) return null;
                  return (
                    <button key={r.id} onClick={()=>{onProduct(p);onClose();}}
                      style={{aspectRatio:'1',background:'var(--surface2)',borderRadius:10,
                        display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
                        border:'none',cursor:'pointer',gap:4,padding:8}}>
                      <CategoryIcon category={p.category} size={36}/>
                      <span style={{fontSize:11,textAlign:'center',lineHeight:1.2,color:'var(--text)',fontWeight:500}}>
                        {p.name.split(' ').slice(0,3).join(' ')}
                      </span>
                      <StarDisplay value={avg(r.taste_rating,r.value_rating,r.quality_rating)} size={10}/>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// BOTTOM NAV
// ══════════════════════════════════════════════════════════════
function BottomNav({ tab, onChange, onScan }) {
  return (
    <nav style={{
      position:'fixed', bottom:0, left:0, right:0, height:'var(--nav)',
      background:'var(--surface)', borderTop:'1px solid var(--border)',
      display:'flex', alignItems:'center', justifyContent:'space-around',
      zIndex:100, paddingBottom:'env(safe-area-inset-bottom,0px)',
    }}>
      {[
        { id:'home',    label:'Home',    Icon:()=><HomeIco a={tab==='home'}/> },
        { id:'search',  label:'Search',  Icon:SearchIco },
        { id:'scan',    label:'',        Icon:null },
        { id:'compare', label:'Compare', Icon:CompareIco },
        { id:'list',    label:'List',    Icon:()=><ListIco a={tab==='list'}/> },
      ].map(item => item.id==='scan' ? (
        <button key="scan" onClick={onScan} style={{
          width:56, height:56, borderRadius:'50%', background:'var(--accent)',
          border:'none', display:'flex', alignItems:'center', justifyContent:'center',
          boxShadow:'0 -2px 12px rgba(74,127,165,.45)', transform:'translateY(-10px)',
          transition:'transform .2s, box-shadow .2s',
        }}
          onMouseEnter={e=>{ e.currentTarget.style.transform='translateY(-12px)'; e.currentTarget.style.boxShadow='0 -4px 16px rgba(74,127,165,.6)'; }}
          onMouseLeave={e=>{ e.currentTarget.style.transform='translateY(-10px)'; e.currentTarget.style.boxShadow='0 -2px 12px rgba(74,127,165,.45)'; }}>
          <BarcodeIco/>
        </button>
      ) : (
        <button key={item.id} onClick={()=>onChange(item.id)}
          style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:3, background:'none',
            border:'none', color: tab===item.id ? 'var(--accent)' : 'var(--muted)',
            fontSize:10, fontWeight:600, padding:'6px 12px', transition:'color .15s' }}>
          <item.Icon/>
          {item.label}
        </button>
      ))}
    </nav>
  );
}

// ══════════════════════════════════════════════════════════════
// ROOT APP
// ══════════════════════════════════════════════════════════════
export default function App() {
  // ── Auth state ────────────────────────────────────────────
  const [user,       setUser]       = useState(null);
  const [authLoading,setAuthLoading]= useState(true);

  // ── Navigation state ──────────────────────────────────────
  const [tab,        setTab]        = useState('home');
  const [scanOpen,   setScanOpen]   = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [product,    setProduct]    = useState(null);   // ProductPage modal
  const [profile,    setProfile]    = useState(null);   // ProfileScreen modal (userId)
  const [compareP,   setCompareP]   = useState(null);
  const [browseCat,  setBrowseCat]  = useState('');   // pre-load for compare tab

  // ── Toast ─────────────────────────────────────────────────
  const [toast,      setToast]      = useState(null);
  const toastTimer = useRef(null);

  function showToast(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(()=>setToast(null), 2800);
  }

  // ── Nav helper ────────────────────────────────────────────
  function navigate(screen, data={}) {
    if(screen==='profile') setProfile(data.userId||null);
    if(screen==='product') setProduct(data.product||null);
    if(screen==='compare') { setCompareP(data.product||null); setTab('compare'); }
  }

  // ── Supabase auth listener ────────────────────────────────
  useEffect(()=>{
    if(IS_DEMO){ setAuthLoading(false); return; }

    // Safety net — show login screen after 4s no matter what
    const timeout = setTimeout(()=>setAuthLoading(false), 4000);

    // onAuthStateChange fires immediately with the current session
    // from local storage — no network call needed on startup.
    // IMPORTANT: clear authLoading immediately so the spinner never gets stuck.
    // Profile fetch from DB happens in the background after loading screen is gone.
    // NOTE: this callback must not await other Supabase calls. supabase-js holds its auth lock
    // while it runs, so awaiting a query here deadlocks every later request (searches spin
    // forever after a token refresh). The profile fetch is pushed out with setTimeout instead.
    const { data:{ subscription } } = supabase.auth.onAuthStateChange((event, session)=>{
      clearTimeout(timeout);
      if(session?.user){
        // Show the app immediately using the auth session data
        setUser(prev => prev ?? { ...session.user });
        setAuthLoading(false);
        if (event === 'TOKEN_REFRESHED') return;   // same user, nothing to re-fetch
        const uid = session.user.id;
        setTimeout(()=>{
          supabase.from('users').select('*').eq('id',uid).maybeSingle().then(({ data })=>{
            if(data) setUser({ ...data });
            else setUser(u => ({ ...u, isNew:true }));
          }, ()=>{});
        }, 0);
      } else {
        setUser(null);
        setAuthLoading(false);
      }
    });

    return ()=>{ subscription.unsubscribe(); clearTimeout(timeout); };
  },[]);

  async function signOut(){
    if(!IS_DEMO) await supabase.auth.signOut();
    setUser(null);
  }

  // ── Shopping list state (global so ProductPage + ListScreen share it) ──
  const [listItems, setListItems] = useState([]);

  const shopListCtx = useMemo(()=>({
    items: listItems,
    setItems: setListItems,
    isInList: (productId) => listItems.some(i=>i.product_id===productId),
    addToList: (product) => {
      if (listItems.some(i=>i.product_id===product.id)) return;
      const item = { id:`sl-${Date.now()}`, product_id:product.id, is_favourite:false,
        is_checked:false, created_at:new Date().toISOString(), product };
      setListItems(prev=>[item,...prev]);
      if(!IS_DEMO && user) supabase.from('shopping_list').insert({user_id:user.id, product_id:product.id}).then(()=>{}, ()=>{});
    },
    removeFromList: (productId) => {
      setListItems(prev=>prev.filter(i=>i.product_id!==productId));
      if(!IS_DEMO && user) supabase.from('shopping_list').delete().eq('user_id',user.id).eq('product_id',productId).then(()=>{}, ()=>{});
    },
    toggleCheck: (id) => setListItems(prev=>prev.map(i=>i.id===id?{...i,is_checked:!i.is_checked}:i)),
    toggleFavourite: (id) => setListItems(prev=>prev.map(i=>i.id===id?{...i,is_favourite:!i.is_favourite}:i)),
    clearChecked: () => setListItems(prev=>prev.filter(i=>!i.is_checked)),
    addManualItem: (product) => {
      const item = { id:`sl-${Date.now()}`, product_id:`manual-${Date.now()}`,
        is_favourite:false, is_checked:false, created_at:new Date().toISOString(), product };
      setListItems(prev=>[item,...prev]);
    },
  }), [listItems, user]);

  // ── Render ────────────────────────────────────────────────
  if(authLoading){
    return (
      <>
        <StyleInjector/>
        <div style={{minHeight:'100dvh',display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:16}}>
          <CategoryIcon category="Other" size={56}/>
          <div className="skeleton" style={{width:120,height:12,borderRadius:6}}/>
        </div>
      </>
    );
  }

  if(!user){
    return (
      <AuthCtx.Provider value={{ user, setUser, signOut }}>
        <ToastCtx.Provider value={{ showToast }}>
          <StyleInjector/>
          <AuthScreen/>
          {toast&&<Toast message={toast}/>}
        </ToastCtx.Provider>
      </AuthCtx.Provider>
    );
  }

  if(user.isNew){
    return (
      <AuthCtx.Provider value={{ user, setUser, signOut }}>
        <ToastCtx.Provider value={{ showToast }}>
          <StyleInjector/>
          <OnboardingScreen/>
          {toast&&<Toast message={toast}/>}
        </ToastCtx.Provider>
      </AuthCtx.Provider>
    );
  }

  const navCtxVal = { navigate };

  return (
    <AuthCtx.Provider value={{ user, setUser, signOut }}>
      <ToastCtx.Provider value={{ showToast }}>
        <ShopListCtx.Provider value={shopListCtx}>
        <NavCtx.Provider value={navCtxVal}>
          <StyleInjector/>

          <div style={{position:'relative',height:'100dvh',minHeight:'-webkit-fill-available',overflow:'hidden',maxWidth:640,margin:'0 auto'}}>

            {/* Tab screens */}
            {tab==='home'    && <HomeScreen key="home"       onProduct={setProduct} onBrowse={c=>{ setBrowseCat(c); setTab('search'); }} onReceipt={()=>setReceiptOpen(true)}/>}
            {tab==='search'  && <SearchScreen key={`search-${browseCat}`} initialCategory={browseCat} onProduct={setProduct}/>}
            {tab==='compare' && <CompareScreen key="compare" focusProduct={compareP}/>}
            {tab==='list'    && <ShoppingListScreen key="list"/>}

            {/* Bottom nav */}
            <BottomNav tab={tab} onChange={t=>{ if(t==='search') setBrowseCat(''); setTab(t); }} onScan={()=>setScanOpen(true)}/>

            {/* Scanner overlay */}
            {scanOpen && (
              <ScanScreen
                onClose={()=>setScanOpen(false)}
                onProduct={p=>{ setProduct(p); setScanOpen(false); }}
                onReceipt={()=>{ setScanOpen(false); setReceiptOpen(true); }}
              />
            )}

            {/* Receipt scanner */}
            {receiptOpen && (
              <ReceiptScan
                onClose={()=>setReceiptOpen(false)}
                onProduct={p=>setProduct(p)}
                searchProducts={(q, store)=>fetchSearchPage(cleanSearch(q), store, '', 0)}
                ProductImage={ProductImage}
              />
            )}

            {/* Product page modal */}
            {product && (
              <ProductPage
                product={product}
                onClose={()=>setProduct(null)}
                onCompare={p=>{ setProduct(null); setCompareP(p); setTab('compare'); }}
              />
            )}

            {/* Profile modal */}
            {profile!==null && (
              <ProfileScreen
                userId={profile||user.id}
                onClose={()=>setProfile(null)}
                onProduct={p=>{ setProfile(null); setProduct(p); }}
              />
            )}

            {/* My profile from avatar tap */}
          </div>

          {toast && <Toast message={toast}/>}
        </NavCtx.Provider>
        </ShopListCtx.Provider>
      </ToastCtx.Provider>
    </AuthCtx.Provider>
  );
}
