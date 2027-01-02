// Build src/data/restaurants.ts from restaurant nutrition: values published by the chain, or USDA lab analyses.
//
//   node scripts/restaurants/build.mjs <folder with the downloads below> <folder with the unzipped USDA JSON>
//
// USDA: FoodData_Central_sr_legacy_food_json_2018-04.json (https://fdc.nal.usda.gov/download-datasets), public domain (CC0 1.0).
//   SR Legacy includes brand-name fast-food items analyzed by USDA. Each item below names its FDC id and the
//   USDA household measure used as the serving; values per serving are the per-100 g values scaled to that weight.
//
// Sources (download them yourself; nothing is fetched here):
//   cfa.html       https://www.chick-fil-a.com/nutrition-allergens  (saved page; nutrition is embedded in it)
//   fiveguys.txt   `pdftotext -layout` of https://fiveguys.com/-/media/public-site/files/allergen-ingredients-and-nutrition-info/five-guys-us-nutrition--allergen-guide-english.pdf
//
// Only published values are used: a value printed as "<1" is left unknown, never rounded to a number.
// Every Five Guys row below is checked against the PDF text and the build fails on any mismatch.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const usdaDir = process.argv[3];
if (!dir || !usdaDir) throw new Error('Usage: node scripts/restaurants/build.mjs <download folder> <USDA folder>');
const RETRIEVED = '2027-01-02';

const CHAINS = [
  { id: 'chick-fil-a', name: 'Chick-fil-A', url: 'https://www.chick-fil-a.com/nutrition-allergens', retrieved: RETRIEVED,
    basis: 'Standard recipes as published by Chick-fil-A (US); customizations are not included.' },
  { id: 'five-guys', name: 'Five Guys', url: 'https://fiveguys.com/-/media/public-site/files/allergen-ingredients-and-nutrition-info/five-guys-us-nutrition--allergen-guide-english.pdf', retrieved: RETRIEVED,
    basis: 'Five Guys US Nutrition & Allergen guide (9-1-2026). Burgers are built to order, so items are listed as components: add a bun, patties and toppings.' },
];

// Chains from USDA SR Legacy (lab analyses of restaurant samples, final release April 2018).
const USDA_SOURCE = 'https://fdc.nal.usda.gov/download-datasets';
const USDA_BASIS = 'USDA lab analysis of restaurant samples (SR Legacy, final release April 2018), not the restaurant\'s current published values; recipes and portions may have changed.';
const usdaChain = (id, name, aliases) => ({ id, name, aliases, url: USDA_SOURCE, retrieved: '2018-04', basis: USDA_BASIS, usda: true });
CHAINS.push(
  usdaChain('mcdonalds', "McDonald's", 'mcdonalds mcd'), usdaChain('wendys', "Wendy's", 'wendys'), usdaChain('burger-king', 'Burger King', 'bk'),
  usdaChain('taco-bell', 'Taco Bell', 'tacobell'), usdaChain('subway', 'Subway', ''), usdaChain('popeyes', 'Popeyes', 'popeye'),
  usdaChain('dominos', "Domino's", 'dominos'), usdaChain('kfc', 'KFC', 'kentucky fried chicken'),
);
CHAINS[0].aliases = 'chickfila chick fil a cfa';
CHAINS[1].aliases = 'fiveguys 5 guys';

const slug = (s) => s.toLowerCase().replace(/[®™�]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (s) => s.replace(/[®™�]/g, '').replace(/\s+/g, ' ').replace(/ w\/ +/g, ' with ').trim();
const num = (v) => (typeof v === 'number' ? v : /^\d+(\.\d+)?$/.test(String(v).trim()) ? Number(v) : null);

// ---------------------------------------------------------------- Chick-fil-A
function chickFilA() {
  const s = readFileSync(join(dir, 'cfa.html'), 'utf8');
  const seen = new Map();
  for (const m of s.matchAll(/\{"ID":\d+,"title":/g)) {
    let o;
    try { o = JSON.parse(balanced(s, m.index)); } catch { continue; }
    if (!seen.has(o.title)) seen.set(o.title, o);
  }
  const GROUPS = { breakfast: 'Breakfast', entrees: 'Entrées', salads: 'Salads', sides: 'Sides', 'kids-meals': 'Kids meals', treats: 'Treats', coffee: 'Treats',
    beverages: 'Drinks', sauces: 'Sauces & dressings', dressings: 'Sauces & dressings', 'featured-flavors': 'Sides', meals: 'Drinks', 'family-style-meals': 'Sides', 'catering-entrees': 'Entrées' };
  // A parent row usually repeats one of its sizes; it is kept only when no listed item has the same values
  // (e.g. the regular Frosted Lemonade, whose only listed variant is the diet one).
  const print = (o) => JSON.stringify(o.fields.map((x) => x.value));
  // "6 pack Chocolate Chunk Cookie" is published with the values of one cookie; the single cookie row is kept instead.
  const SKIP = new Set(['6 pack Chocolate Chunk Cookie']);
  const RENAME = { 'Hot Coffees': 'Hot Coffee' };
  const leafPrints = new Set([...seen.values()].filter((o) => !o.sub_items.length && !SKIP.has(clean(o.title)) && !/\/catering\//.test(o.link || '')).map(print));
  const out = [];
  for (const o of seen.values()) {
    if (o.sub_items.length && leafPrints.has(print(o))) continue;
    const link = o.link || '';
    if (SKIP.has(clean(o.title))) continue;
    const title = RENAME[clean(o.title)] ?? clean(o.title);
    if (/\/catering\//.test(link) || /Tray\b|Bundle\b|Football|^Gallon |^Bag of Ice/.test(title)) continue;
    if (/^Frosted (?!Lemonade|Coffee)/.test(title) || /Float$/.test(title)) continue; // fountain flavors of one shake
    const cat = /\/menu\/([^/]+)\//.exec(link)?.[1];
    const tag = /itemTag=([A-Z_0-9]+)/.exec(link)?.[1] ?? '';
    const group = cat ? GROUPS[cat] : /LEMONADE|TEA|COLA|DRPEPPER|JUICE|WATER|MILK/.test(tag) ? 'Drinks' : /ALLACART/.test(tag) ? 'Sauces & dressings' : 'Components';
    if (!group) throw new Error(`No group for ${title} (${link})`);
    const f = Object.fromEntries(o.fields.map((x) => [x.label, x.value]));
    const grams = /^(\d+(?:\.\d+)?)\s*g$/.exec(String(f['Serving Size']).trim());
    out.push({
      id: `cfa-${slug(title)}`, chain: 'chick-fil-a', name: title, group,
      serving: grams ? `${grams[1]} g` : String(f['Serving Size']), ...(grams ? { grams: Number(grams[1]) } : {}),
      n: nutrients({ kcal: f.Calories, protein: f['Protein (g)'], carbs: f['Carbohydrates (g)'], fat: f['Fat (g)'],
        fiber: f['Fiber (g)'], sugar: f['Sugar (g)'], sodium: f['Sodium (mg)'], satFat: f['Sat. Fat (g)'], cholesterol: f['Cholesterol (mg)'] }),
    });
  }
  return out;
}
function balanced(s, start) {
  let depth = 0, str = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === '{') depth++; else if (c === '}' && --depth === 0) return s.slice(start, i + 1);
  }
  throw new Error('Unbalanced JSON');
}

// ---------------------------------------------------------------- Five Guys
// Columns: serving g, kcal, kcal from fat, fat, sat fat, trans fat, cholesterol mg, sodium mg, carbs, fiber, sugars, protein.
// The PDF prints some names on a different line from their values; those rows are listed in the guide's order
// (e.g. the four fry sizes), which the guide's own layout keeps (Hamburger Bun = 77 g / 240 kcal, then Hot Dog Bun).
const FIVE_GUYS = [
  ['Burger components', [
    ['Hamburger patty', '65 302 160 17 8 1 60 50 0 0 0 16'],
    ['Mini patty', '35 163 86 9 4 1 32 27 0 0 0 9'],
    ['Hamburger bun', '77 240 80 8 3 0 5 310 35 1 6 7'],
    ['Mini bun', '37 120 40 3 1 0 2 170 20 1 4 3'],
    ['Hot dog bun', '71 220 73 7 2 0 4 290 33 1 6 6'],
    ['Hot dog (supplier H)', '90 280 235 26 12 1 56 800 1 0 0 11'],
    ['Hot dog (supplier K)', '90 260 220 24 9 1 60 750 1 0 0 11'],
    ['Bacon, 2 pieces (supplier S)', '14 70 50 6 2 0 15 210 0 0 0 5'],
    ['Bacon, 2 pieces (supplier D)', '14 73 48 5 2 0 11 213 0 0 0 6'],
    ['Bacon, 1 piece (supplier D)', '7 36 24 3 1 0 5 106 0 0 0 3'],
    ['Cheese, 1 slice (supplier K)', '19 70 50 6 3.5 0 20 300 <1 0 <1 4'],
    ['Cheese, 1 slice (supplier S)', '19 70 50 6 3.5 0 20 330 1 0 <1 3'],
  ]],
  ['Fries', [
    ['Mini Five Guys Style fries', '175 405 157 17 3 0 0 409 55 6 1.5 6'],
    ['Little Five Guys Style fries', '227 526 204 23 4 0 0 531 72 8 2 8'],
    ['Regular Five Guys Style fries', '411 953 370 41 7 0 0 962 131 15 4 15'],
    ['Large Five Guys Style fries', '567 1314 511 57 10 0 0 1327 181 21 6 20'],
    ['Mini Cajun Style fries', '178 413 160 17 3 0 0 417 56 6 1.5 6'],
    ['Little Cajun Style fries', '232 540 204 28 4 0 0 862 75 8 2 8'],
    ['Regular Cajun Style fries', '416 967 370 41 7 0 0 1293 134 15 4 15'],
    ['Large Cajun Style fries', '572 1328 511 57 10 0 0 1658 184 21 6 20'],
  ]],
  ['Toppings', [
    ['A.1. Sauce', '17 15 0 0 0 0 0 280 3 0 2 0'],
    ['BBQ sauce', '28 49 0 0 0 0 0 400 15 <1 10 <1'],
    ['Green peppers', '25 3 0 0 0 0 0 1 1 <1 <1 0'],
    ['Grilled mushrooms', '21 6 0 0 0 0 0 50 1 0 1 0'],
    ['Hot sauce', '5 0 0 0 0 0 0 200 0 0 0 0'],
    ['Jalapeño peppers', '11 3 0 0 0 0 0 0 <1 0 0 0'],
    ['Ketchup', '17 30 0 0 0 0 0 160 5 0 4 0'],
    ['Lettuce', '30 3 0 0 0 0 0 3 1 <1 <1 0'],
    ['Mayonnaise (supplier K)', '14 111 100 11 1.5 0 10 70 0 0 0 0'],
    ['Mayonnaise (supplier S)', '14 103 101 11 2 0 7 69 0 0 0 0'],
    ['Mustard', '5 0 0 0 0 0 0 55 0 0 0 0'],
    ['Onions or grilled onions', '26 11 0 0 0 0 0 1 2 <1 1 0'],
    ['Pickles (supplier M)', '28 0 0 0 0 0 0 260 0 0 0 0'],
    ['Pickles (supplier B)', '28 0 0 0 0 0 0 240 0 0 0 0'],
    ['Relish', '15 16 0 0 0 0 0 85 4 0 3 0'],
    ['Tomatoes', '52 8 0 0 0 0 0 3 2 <1 1 <1'],
  ]],
  ['Milkshakes', [
    ['Vanilla shake base', '315 524 230 25 16 0 96 317 65 0 64 10'],
    ['Mini vanilla shake base', '155 250 114 12 8 0 48 157 33 0 32 5'],
    ['Whipped cream (supplier S)', '7 7 15 1.5 1 0 5 0 1 0 1 0'],
    ['Whipped cream (supplier A)', '6 6 15 1.5 1 0 5 0 1 0 1 0'],
    ['Shake mix-in: blackberry sauce', '60 80 0 0 0 0 0 0 20 <1 18 0'],
    ['Shake mix-in: banana', '120 174 <1 0 0 0 0 31 43 2 33 <1'],
    ['Shake mix-in: chocolate', '50 133 7 2 2 0 0 30 30 2 22 2'],
    ['Shake mix-in: coffee', '17 27 <1 <1 0 0 0 105 7 <1 1 <1'],
    ['Shake mix-in: Oreo crème', '50 320 224 25 7 0 0 48 23 0 23 0'],
    ['Shake mix-in: Oreo cookie pieces', '25 120 46 5 1 0 0 86 18 <1 10 1'],
    ['Shake mix-in: peanut butter', '50 322 250 29 5 0 0 218 9 3 4 9'],
    ["Shake mix-in: Reese's Peanut Butter Cup", '28 150 80 8 3 0 2 98 15 1 14 3'],
    ['Shake mix-in: salted caramel', '50 155 3 <1 <1 0 2 290 37 0 28 <1'],
    ['Shake mix-in: strawberry', '80 107 <1 <1 0 0 0 12 28 1 24 <1'],
  ]],
];
function fiveGuys() {
  const rows = new Set(readFileSync(join(dir, 'fiveguys.txt'), 'utf8').split(/\r?\n/)
    .map((l) => (l.match(/<\s?1|\d+(?:\.\d+)?/g) ?? []).map((t) => t.replace(/\s/g, '')).join(' ')));
  const out = [];
  for (const [group, items] of FIVE_GUYS) for (const [name, values] of items) {
    // The row must appear in the PDF text as printed (possibly after the item's name on the same line).
    if (![...rows].some((r) => r === values || r.endsWith(` ${values}`))) throw new Error(`Five Guys row not found in the PDF: ${name} ${values}`);
    const v = values.split(' ');
    out.push({
      id: `fg-${slug(name)}`, chain: 'five-guys', name, group, serving: `${v[0]} g`, grams: Number(v[0]),
      n: nutrients({ kcal: v[1], protein: v[11], carbs: v[8], fat: v[3], fiber: v[9], sugar: v[10], sodium: v[7], satFat: v[4], cholesterol: v[6] }),
    });
  }
  return out;
}

/** Core values are null when not published as a number; extras are left out. */
function nutrients(raw) {
  const n = {};
  for (const k of ['kcal', 'protein', 'carbs', 'fat']) n[k] = num(raw[k]);
  for (const k of ['fiber', 'sugar', 'sodium', 'satFat', 'cholesterol']) { const x = num(raw[k]); if (x !== null) n[k] = x; }
  if (n.kcal === null) throw new Error(`Missing calories: ${JSON.stringify(raw)}`);
  return n;
}

// ---------------------------------------------------------------- USDA SR Legacy
// [chain, FDC id, name, group, [[USDA measure text, size label or '']...]]
const sub = (id, name) => ['subway', id, name, 'Subs', [['6 inch sub', '6-inch'], ['12 inch sub', 'Footlong']]];
const slice = (id, name) => ['dominos', id, name, 'Pizza', [['1 slice', '1 slice']]];
const USDA_ITEMS = [
  // McDonald's
  ['mcdonalds', 170720, 'Big Mac', 'Burgers', [['1 item 7.6 oz', '']]],
  ['mcdonalds', 170719, 'Quarter Pounder with Cheese', 'Burgers', [['1 item 7.1 oz', '']]],
  ['mcdonalds', 170321, 'Quarter Pounder (no cheese)', 'Burgers', [['1 item', '']]],
  ['mcdonalds', 172066, 'Double Quarter Pounder with Cheese', 'Burgers', [['1 item', '']]],
  ['mcdonalds', 170717, 'Hamburger', 'Burgers', [['1 sandwich', '']]],
  ['mcdonalds', 170320, 'Cheeseburger', 'Burgers', [['1 item 4 oz', '']]],
  ['mcdonalds', 172065, 'Double Cheeseburger', 'Burgers', [['1 sandwich', '']]],
  ['mcdonalds', 173305, 'McChicken', 'Chicken & fish', [['1 sandwich', '']]],
  ['mcdonalds', 170319, 'Filet-O-Fish', 'Chicken & fish', [['1 sandwich', '']]],
  ['mcdonalds', 173297, 'Chicken McNuggets', 'Chicken & fish', [['4 pieces', '4 pieces'], ['6 pieces', '6 pieces'], ['10 pieces', '10 pieces']]],
  ['mcdonalds', 170721, 'French fries', 'Fries & sides', [['1 kids serving', 'kids'], ['1 small serving', 'small'], ['1 medium serving', 'medium'], ['1 large serving', 'large']]],
  ['mcdonalds', 172074, 'Side salad', 'Fries & sides', [['1 item 3.1 oz', '']]],
  ['mcdonalds', 172059, 'Sausage McGriddles', 'Breakfast', [['1 item', '']]],
  ['mcdonalds', 172060, 'Sausage, Egg & Cheese McGriddles', 'Breakfast', [['1 item 7 oz', '']]],
  ['mcdonalds', 173300, 'Bacon, Egg & Cheese McGriddles', 'Breakfast', [['1 item 5.8 oz', '']]],
  ['mcdonalds', 173307, 'Egg McMuffin', 'Breakfast', [['1 sandwich', '']]],
  ['mcdonalds', 173308, 'Sausage McMuffin', 'Breakfast', [['1 item 4 oz', '']]],
  ['mcdonalds', 172068, 'Sausage McMuffin with Egg', 'Breakfast', [['1 item 5.8 oz', '']]],
  ['mcdonalds', 172069, 'Bacon, Egg & Cheese Biscuit', 'Breakfast', [['1 item 4.9 oz', '']]],
  ['mcdonalds', 172070, 'Sausage Biscuit', 'Breakfast', [['1 item 4.1 oz', '']]],
  ['mcdonalds', 172071, 'Sausage Biscuit with Egg', 'Breakfast', [['1 item 5.7 oz', '']]],
  ['mcdonalds', 170776, 'Chicken Biscuit (Southern Style)', 'Breakfast', [['1 biscuit regular size biscuit', '']]],
  ['mcdonalds', 172063, 'Sausage Burrito', 'Breakfast', [['1 burrito', '']]],
  ['mcdonalds', 173298, 'Hash Brown', 'Breakfast', [['1 serving 1 patty', '']]],
  ['mcdonalds', 173299, 'Hotcakes (plain, 3 hotcakes)', 'Breakfast', [['3 hotcakes 5.3 oz', '']]],
  ['mcdonalds', 173311, 'Hotcakes with 2 pats margarine & syrup', 'Breakfast', [['1 item', '']]],
  ['mcdonalds', 173310, 'Hotcakes and Sausage', 'Breakfast', [['1 item', '']]],
  ['mcdonalds', 172064, 'Big Breakfast', 'Breakfast', [['1 item 9.5 oz', '']]],
  ['mcdonalds', 173309, 'Big Breakfast with Hotcakes (with syrup and margarine)', 'Breakfast', [['1 item 14.8 oz', '']]],
  ['mcdonalds', 172075, "Fruit 'n Yogurt Parfait", 'Breakfast', [['1 item 5.2 oz', '']]],
  ['mcdonalds', 173302, 'Hot Fudge Sundae', 'Desserts', [['1 item (6.3 oz)', '']]],
  ['mcdonalds', 173301, 'Hot Caramel Sundae', 'Desserts', [['1 item (6.4 oz)', '']]],
  ['mcdonalds', 172062, 'Strawberry Sundae', 'Desserts', [['1 item (6.3 oz)', '']]],
  ['mcdonalds', 172061, 'Vanilla Cone', 'Desserts', [['1 item (3.2 oz)', '']]],
  ['mcdonalds', 173303, "McFlurry with M&M'S", 'Desserts', [['1 regular (12 fl oz)', 'regular'], ['1 large (16 fl oz)', 'large']]],
  ['mcdonalds', 173304, 'McFlurry with Oreo', 'Desserts', [['1 regular (12 fl oz)', 'regular'], ['1 large (16 fl oz)', 'large']]],
  // Wendy's
  ['wendys', 170772, "Dave's Single", 'Burgers', [['1 sandwich', '']]],
  ['wendys', 170322, 'Classic Single with cheese', 'Burgers', [['1 item', '']]],
  ['wendys', 170722, 'Classic Single (no cheese)', 'Burgers', [['1 item', '']]],
  ['wendys', 170325, 'Classic Double with cheese', 'Burgers', [['1 item', '']]],
  ['wendys', 170323, 'Jr. Hamburger', 'Burgers', [['1 item', '']]],
  ['wendys', 170324, 'Jr. Cheeseburger', 'Burgers', [['1 item', '']]],
  ['wendys', 170784, 'Double Stack', 'Burgers', [['1 sandwich', '']]],
  ['wendys', 170723, 'Homestyle Chicken Sandwich', 'Chicken', [['1 item', '']]],
  ['wendys', 170724, 'Grilled Chicken Sandwich (Ultimate Chicken Grill)', 'Chicken', [['1 item', '']]],
  ['wendys', 170725, 'Chicken Nuggets', 'Chicken', [['5 pieces', '5 pieces'], ['10 pieces', '10 pieces']]],
  ['wendys', 170726, 'French fries', 'Sides', [["1 kid's meal Serving", 'kids'], ['1 small Serving', 'small'], ['1 medium Serving', 'medium'], ['1 large Serving', 'large']]],
  ['wendys', 170326, 'Frosty', 'Desserts', [['1 junior 6 oz. cup', 'junior'], ['1 small 12 oz. cup', 'small'], ['1 medium 16 oz. cup', 'medium']]],
  // Burger King
  ['burger-king', 170728, 'Whopper', 'Burgers', [['1 item', '']]],
  ['burger-king', 170727, 'Whopper (no cheese)', 'Burgers', [['1 item', '']]],
  ['burger-king', 170730, 'Double Whopper with cheese', 'Burgers', [['1 item', '']]],
  ['burger-king', 170729, 'Double Whopper (no cheese)', 'Burgers', [['1 item', '']]],
  ['burger-king', 170328, 'Hamburger', 'Burgers', [['1 sandwich', '']]],
  ['burger-king', 170329, 'Cheeseburger', 'Burgers', [['1 item', '']]],
  ['burger-king', 170374, 'Double Cheeseburger', 'Burgers', [['1 sandwich', '']]],
  ['burger-king', 170331, 'Original Chicken Sandwich', 'Chicken & fish', [['1 sandwich', '']]],
  ['burger-king', 170330, 'Fish sandwich (Premium Fish Sandwich)', 'Chicken & fish', [['1 sandwich', '']]],
  ['burger-king', 170731, 'Chicken Strips', 'Chicken & fish', [['1 strip', '1 strip'], ['1 serving 5 pieces', '5 pieces']]],
  ['burger-king', 170327, 'French fries', 'Sides', [['1 small serving', 'small'], ['1 medium serving', 'medium'], ['1 large serving', 'large']]],
  ['burger-king', 170771, 'Onion Rings', 'Sides', [['1 small', 'small'], ['1 medium', 'medium'], ['1 large', 'large']]],
  ['burger-king', 172076, "Croissan'wich with Egg & Cheese", 'Breakfast', [['1 item', '']]],
  ['burger-king', 173315, "Croissan'wich with Sausage, Egg & Cheese", 'Breakfast', [['1 sandwich', '']]],
  ['burger-king', 173316, "Croissan'wich with Sausage & Cheese", 'Breakfast', [['1 item', '']]],
  ['burger-king', 172077, 'French Toast Sticks', 'Breakfast', [['1 serving 5 sticks', '5 sticks']]],
  ['burger-king', 172078, 'Hash Brown Rounds', 'Breakfast', [['1 serving', '']]],
  ['burger-king', 170700, 'Vanilla Shake', 'Desserts', [['1 small 12 fl oz', 'small'], ['1 medium 16 fl oz', 'medium']]],
  // Taco Bell
  ['taco-bell', 170332, 'Crunchy Taco (beef, cheese, lettuce)', 'Tacos', [['1 each taco', '']]],
  ['taco-bell', 170333, 'Soft Taco with beef', 'Tacos', [['1 each taco', '']]],
  ['taco-bell', 170732, 'Soft Taco with chicken', 'Tacos', [['1 each taco', '']]],
  ['taco-bell', 170733, 'Soft Taco with steak', 'Tacos', [['1 item', '']]],
  ['taco-bell', 170734, 'Bean Burrito', 'Burritos', [['1 each burrito', '']]],
  ['taco-bell', 170735, 'Burrito Supreme with beef', 'Burritos', [['1 burrito', '']]],
  ['taco-bell', 170334, 'Burrito Supreme with chicken', 'Burritos', [['1 item', '']]],
  ['taco-bell', 170335, 'Burrito Supreme with steak', 'Burritos', [['1 item', '']]],
  ['taco-bell', 170336, 'Nachos', 'Nachos & salads', [['1 serving', '']]],
  ['taco-bell', 170337, 'Nachos Supreme', 'Nachos & salads', [['1 serving', '']]],
  ['taco-bell', 170736, 'Taco Salad', 'Nachos & salads', [['1 item', '']]],
  // Subway (white bread; toppings as described)
  sub(170711, 'Turkey Breast sub (lettuce, tomato)'), sub(170712, 'Black Forest Ham sub (lettuce, tomato)'),
  sub(170713, 'Roast Beef sub (lettuce, tomato)'), sub(170314, 'Oven Roasted Chicken sub (lettuce, tomato)'),
  sub(170705, 'Sweet Onion Chicken Teriyaki sub (lettuce, tomato, sweet onion sauce)'), sub(170708, 'Meatball Marinara sub (no toppings)'),
  sub(170316, 'Tuna sub (lettuce, tomato)'), sub(170307, 'Subway Club sub (lettuce, tomato)'),
  sub(170310, 'Steak & Cheese sub (American cheese, lettuce, tomato)'), sub(170315, 'Cold Cut sub (lettuce, tomato)'),
  sub(170312, 'B.L.T. sub'),
  // Popeyes (mild; pieces with skin and breading)
  ['popeyes', 170353, 'Chicken breast, mild', 'Chicken', [['1 breast, with skin', '']]],
  ['popeyes', 170354, 'Chicken drumstick, mild', 'Chicken', [['1 drumstick, with skin', '']]],
  ['popeyes', 170750, 'Chicken thigh, mild', 'Chicken', [['1 thigh with skin', '']]],
  ['popeyes', 170751, 'Chicken wing, mild', 'Chicken', [['1 wing, with skin', '']]],
  ['popeyes', 172088, 'Chicken tenders, mild', 'Chicken', [['1 strip', '1 strip']]],
  ['popeyes', 170338, 'Chicken tenders, spicy', 'Chicken', [['1 strip', '1 strip']]],
  ['popeyes', 172086, 'Biscuit', 'Sides', [['1 biscuit', '']]],
  ['popeyes', 172087, 'Coleslaw', 'Sides', [['1 package', '1 package']]],
  // Domino's (14-inch)
  slice(173282, '14" Cheese pizza, Hand Tossed'), slice(172043, '14" Cheese pizza, Crunchy Thin'), slice(173283, '14" Cheese pizza, Deep Dish'),
  slice(172044, '14" Pepperoni pizza, Hand Tossed'), slice(170370, '14" Pepperoni pizza, Crunchy Thin'), slice(172045, '14" Pepperoni pizza, Deep Dish'),
  slice(170766, '14" Sausage pizza, Hand Tossed'), slice(170371, '14" Sausage pizza, Crunchy Thin'), slice(170767, '14" Sausage pizza, Deep Dish'),
  slice(172046, '14" ExtravaganZZa pizza, Hand Tossed'),
  // KFC (pieces with skin and breading)
  ['kfc', 170744, 'Original Recipe chicken breast', 'Chicken', [['1 breast, with skin', '']]],
  ['kfc', 170745, 'Original Recipe drumstick', 'Chicken', [['1 drumstick, with skin', '']]],
  ['kfc', 170346, 'Original Recipe thigh', 'Chicken', [['1 thigh, with skin', '']]],
  ['kfc', 170347, 'Original Recipe wing', 'Chicken', [['1 wing, with skin', '']]],
  ['kfc', 170348, 'Extra Crispy chicken breast', 'Chicken', [['1 breast, with skin', '']]],
  ['kfc', 170349, 'Extra Crispy drumstick', 'Chicken', [['1 drumstick, with skin', '']]],
  ['kfc', 170746, 'Extra Crispy thigh', 'Chicken', [['1 thigh, with skin', '']]],
  ['kfc', 170747, 'Extra Crispy wing', 'Chicken', [['1 wing, with skin', '']]],
  ['kfc', 170341, 'Crispy Chicken Strips', 'Chicken', [['1 strip', '1 strip']]],
  ['kfc', 170737, 'Popcorn Chicken', 'Chicken', [['10 pieces', '10 pieces']]],
  ['kfc', 170339, 'Biscuit', 'Sides', [['1 biscuit', '']]],
  ['kfc', 170340, 'Coleslaw', 'Sides', [['1 package', '1 package']]],
];
// USDA nutrient ids (as in scripts/usda/build-catalog.mjs).
const USDA_NUTRIENTS = { kcal: [1008, 2047, 2048], protein: [1003], carbs: [1005, 1050], fat: [1004], fiber: [1079], sugar: [2000, 1063], sodium: [1093], satFat: [1258], cholesterol: [1253] };
const measureText = (p) => [p.amount ?? '', p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '', p.modifier ?? '',
  p.portionDescription && p.portionDescription !== 'Quantity not specified' ? p.portionDescription : ''].join(' ').replace(/\s+/g, ' ').trim();
function usda() {
  const foods = Object.values(JSON.parse(readFileSync(join(usdaDir, 'FoodData_Central_sr_legacy_food_json_2018-04.json'), 'utf8')))[0];
  const byId = new Map(foods.map((f) => [f.fdcId, f]));
  const out = [];
  for (const [chain, fdcId, name, group, measures] of USDA_ITEMS) {
    const f = byId.get(fdcId);
    if (!f) throw new Error(`FDC ${fdcId} not in SR Legacy`);
    const brand = CHAINS.find((c) => c.id === chain).name.toUpperCase();
    if (!f.description.toUpperCase().includes(brand)) throw new Error(`FDC ${fdcId} "${f.description}" is not ${brand}`);
    const amounts = new Map(f.foodNutrients.filter((n) => typeof n.amount === 'number').map((n) => [n.nutrient.id, n.amount]));
    const per100 = {};
    for (const [k, idList] of Object.entries(USDA_NUTRIENTS)) { const id = idList.find((i) => amounts.has(i)); if (id !== undefined) per100[k] = amounts.get(id); }
    for (const k of ['kcal', 'protein', 'carbs', 'fat']) if (!(k in per100)) throw new Error(`FDC ${fdcId} lacks ${k}`);
    for (const [text, size] of measures) {
      const p = (f.foodPortions ?? []).find((x) => measureText(x) === text);
      if (!p) throw new Error(`FDC ${fdcId}: no measure "${text}" (has: ${(f.foodPortions ?? []).map(measureText).join(' | ')})`);
      const g = p.gramWeight;
      const scale = (v, d) => Math.round((v * g) / 100 * 10 ** d) / 10 ** d;
      const n = {};
      for (const k of ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'satFat', 'cholesterol']) {
        if (k in per100) n[k] = scale(per100[k], k === 'kcal' || k === 'sodium' || k === 'cholesterol' ? 0 : 1);
      }
      const full = size ? `${name}, ${size}` : name;
      out.push({ id: `${chain}-${fdcId}${size ? `-${slug(size)}` : ''}`, chain, name: full, group, serving: `${text} (${g} g)`, grams: g, fdcId, n });
    }
  }
  return out;
}

const items = [...chickFilA(), ...fiveGuys(), ...usda()];
const ids = new Set();
for (const i of items) {
  if (ids.has(i.id)) throw new Error(`Duplicate id ${i.id}`);
  ids.add(i.id);
  for (const [k, v] of Object.entries(i.n)) if (v !== null && (v < 0 || !Number.isFinite(v))) throw new Error(`Bad ${k} for ${i.id}`);
}
const data = { chains: CHAINS, items };
const header = `// Generated by scripts/restaurants/build.mjs from official US restaurant nutrition (see chains[].url). Do not edit by hand.\n`;
writeFileSync(new URL('../../src/data/restaurants.ts', import.meta.url), `${header}const data: unknown = ${JSON.stringify(data)};\nexport default data;\n`);
const counts = Object.fromEntries(CHAINS.map((c) => [c.name, items.filter((i) => i.chain === c.id).length]));
console.log(`Wrote ${items.length} restaurant items`, counts);
