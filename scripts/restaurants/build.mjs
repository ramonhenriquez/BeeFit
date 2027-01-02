// Build src/data/restaurants.ts from USDA FoodData Central SR Legacy (public domain, CC0 1.0).
//
//   node scripts/restaurants/build.mjs <folder with the unzipped USDA JSON>
//
// Source: FoodData_Central_sr_legacy_food_json_2018-04.json from https://fdc.nal.usda.gov/download-datasets.
//   SR Legacy includes brand-name fast-food items analyzed by USDA. Each item below names its FDC id and the
//   USDA household measure used as the serving; values per serving are the per-100 g values scaled to that weight.
//
// Only public-domain data is bundled. Nutrition a chain publishes under personal-use terms is not: people
// can import it into their own foods instead (Settings > Import restaurant foods; docs/restaurant-import.md).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const usdaDir = process.argv[2];
if (!usdaDir) throw new Error('Usage: node scripts/restaurants/build.mjs <USDA folder>');

// Chains from USDA SR Legacy (lab analyses of restaurant samples, final release April 2018).
const USDA_SOURCE = 'https://fdc.nal.usda.gov/download-datasets';
const USDA_BASIS = 'USDA lab analysis of restaurant samples (SR Legacy, final release April 2018), not the restaurant\'s current published values; recipes and portions may have changed.';
const usdaChain = (id, name, aliases) => ({ id, name, aliases, url: USDA_SOURCE, retrieved: '2018-04', basis: USDA_BASIS, usda: true });
const CHAINS = [
  usdaChain('mcdonalds', "McDonald's", 'mcdonalds mcd'), usdaChain('wendys', "Wendy's", 'wendys'), usdaChain('burger-king', 'Burger King', 'bk'),
  usdaChain('taco-bell', 'Taco Bell', 'tacobell'), usdaChain('subway', 'Subway', ''), usdaChain('popeyes', 'Popeyes', 'popeye'),
  usdaChain('dominos', "Domino's", 'dominos'), usdaChain('kfc', 'KFC', 'kentucky fried chicken'),
];

const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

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

const items = usda();
const ids = new Set();
for (const i of items) {
  if (ids.has(i.id)) throw new Error(`Duplicate id ${i.id}`);
  ids.add(i.id);
  for (const [k, v] of Object.entries(i.n)) if (v !== null && (v < 0 || !Number.isFinite(v))) throw new Error(`Bad ${k} for ${i.id}`);
}
const data = { chains: CHAINS, items };
const header = `// Generated by scripts/restaurants/build.mjs from USDA FoodData Central SR Legacy (public domain). Do not edit by hand.\n`;
writeFileSync(new URL('../../src/data/restaurants.ts', import.meta.url), `${header}const data: unknown = ${JSON.stringify(data)};\nexport default data;\n`);
const counts = Object.fromEntries(CHAINS.map((c) => [c.name, items.filter((i) => i.chain === c.id).length]));
console.log(`Wrote ${items.length} restaurant items`, counts);
