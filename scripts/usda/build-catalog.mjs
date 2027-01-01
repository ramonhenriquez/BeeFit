// Build src/data/usda-catalog.json from the official USDA FoodData Central downloads.
// Usage: node scripts/usda/build-catalog.mjs <folder with the two unzipped USDA JSON files>
//   https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_json_2026-10-29.zip
//   https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip
// Values are copied, never estimated: a nutrient USDA does not report is left out (unknown, not 0).
import { readFileSync, writeFileSync } from 'node:fs';
import { FOODS } from './foods.mjs';

const DATASETS = {
  ff: { file: 'FoodData_Central_foundation_food_json_2026-10-29.json', name: 'Foundation Foods', version: '2026-10-29' },
  sr: { file: 'FoodData_Central_sr_legacy_food_json_2018-04.json', name: 'SR Legacy', version: '2018-04' },
};
// BeeFit key -> USDA nutrient ids in order of preference. Energy: kcal (1008), else Atwater General (2047), else Specific (2048).
const NUTRIENTS = {
  kcal: [1008, 2047, 2048], protein: [1003], carbs: [1005, 1050], fat: [1004],
  fiber: [1079], sugar: [2000, 1063], sodium: [1093], satFat: [1258], cholesterol: [1253],
  potassium: [1092], calcium: [1087], iron: [1089], magnesium: [1090], zinc: [1095],
  vitC: [1162], vitA: [1106], vitD: [1114], vitB12: [1178], folate: [1190],
};
const CORE = ['kcal', 'protein', 'carbs', 'fat'];

const dir = process.argv[2];
if (!dir) throw new Error('Pass the folder containing the unzipped USDA JSON files.');
// Compare descriptions with whitespace collapsed: a few USDA descriptions carry doubled or trailing spaces.
const norm = (d) => d.replace(/\s+/g, ' ').trim();
const byDesc = {};
for (const [ds, { file }] of Object.entries(DATASETS)) {
  const foods = Object.values(JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')))[0];
  byDesc[ds] = new Map();
  for (const f of foods) { const k = norm(f.description); byDesc[ds].set(k, [...(byDesc[ds].get(k) ?? []), f]); }
}

const round = (v) => Math.round(v * 100) / 100;
const errors = []; const out = []; const seen = new Set();
for (const [ds, desc, name, category, state] of FOODS) {
  const matches = byDesc[ds].get(norm(desc)) ?? [];
  if (matches.length !== 1) { errors.push(`${ds}: ${matches.length} matches for "${desc}"`); continue; }
  const f = matches[0];
  if (seen.has(f.fdcId)) { errors.push(`duplicate fdcId ${f.fdcId}`); continue; }
  seen.add(f.fdcId);
  const amounts = new Map(f.foodNutrients.filter((n) => typeof n.amount === 'number').map((n) => [n.nutrient.id, n.amount]));
  const n = {};
  for (const [key, ids] of Object.entries(NUTRIENTS)) {
    const id = ids.find((i) => amounts.has(i));
    if (id !== undefined) n[key] = round(amounts.get(id));
  }
  // USDA "carbohydrate by difference" can be slightly negative; BeeFit never stores negatives, and never alters values, so pick another record.
  const negative = Object.entries(n).filter(([, v]) => v < 0).map(([k]) => k);
  if (negative.length) { errors.push(`${ds} ${f.fdcId} "${desc}" has negative ${negative.join(', ')}`); continue; }
  const missing = CORE.filter((k) => !(k in n));
  if (missing.length) { errors.push(`${ds} ${f.fdcId} "${desc}" lacks ${missing.join(', ')}`); continue; }
  const portions = (f.foodPortions ?? [])
    .filter((p) => p.gramWeight > 0)
    .map((p) => {
      const unit = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '';
      const label = [p.amount ?? p.value ?? '', unit, p.modifier ?? ''].join(' ').replace(/\s+/g, ' ').trim();
      return [label, round(p.gramWeight)];
    })
    .filter(([label]) => label)
    .slice(0, 3);
  out.push({ fdcId: f.fdcId, dataset: ds, name, usda: matches[0].description.trim(), category, state, n, ...(portions.length ? { portions } : {}) });
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const catalog = {
  source: 'USDA FoodData Central (https://fdc.nal.usda.gov/)',
  datasets: Object.fromEntries(Object.entries(DATASETS).map(([k, { name, version }]) => [k, { name, version }])),
  basis: 'per 100 g edible portion',
  foods: out,
};
writeFileSync(new URL('../../src/data/usda-catalog.json', import.meta.url), `${JSON.stringify(catalog)}\n`);
console.log(`Wrote ${out.length} foods (${out.filter((f) => f.dataset === 'ff').length} Foundation, ${out.filter((f) => f.dataset === 'sr').length} SR Legacy).`);
