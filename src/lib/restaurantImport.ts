import type { Food, Nutrition } from '../types';
import { knownChainId } from './restaurants';

// ---------------------------------------------------------------------------
// Import restaurant nutrition the user has collected (CSV or JSON) into their
// own foods. Nothing is published: records live only in this device's data and
// its backups. Imported foods are ordinary restaurant foods (category
// `restaurant`, unit `serving`), so search, favorites, recents, fractional
// servings and grocery exclusion work exactly as for the bundled library.
// Format: docs/restaurant-import.md.
// ---------------------------------------------------------------------------

export const IMPORT_PREFIX = 'import:';

/** Canonical field names, in template order. Units: per 1 serving; g, except sodium and cholesterol in mg. */
export const IMPORT_FIELDS = ['restaurant', 'item', 'variant', 'serving', 'calories', 'protein', 'carbs', 'fat',
  'fiber', 'sugar', 'saturated_fat', 'sodium', 'cholesterol', 'source_url', 'retrieved'] as const;
/** Empty templates (also in docs/templates/). A blank record is ignored on import. */
export const CSV_TEMPLATE = `${IMPORT_FIELDS.join(',')}\n`;
export const JSON_TEMPLATE = `${JSON.stringify([Object.fromEntries(IMPORT_FIELDS.map((f) => [f, '']))], null, 2)}\n`;
const MAX_ROWS = 5000;

/** Column name (lowercase, spaces/dashes as _) -> field. */
const ALIASES: Record<string, Field> = {
  restaurant: 'restaurant', chain: 'restaurant', brand: 'restaurant',
  item: 'item', menu_item: 'item', name: 'item',
  variant: 'variant', size: 'variant',
  serving: 'serving', serving_size: 'serving', serving_description: 'serving',
  calories: 'calories', kcal: 'calories', energy_kcal: 'calories',
  protein: 'protein', protein_g: 'protein',
  carbs: 'carbs', carbohydrates: 'carbs', carbohydrates_g: 'carbs', carbs_g: 'carbs',
  fat: 'fat', total_fat: 'fat', fat_g: 'fat', total_fat_g: 'fat',
  fiber: 'fiber', fiber_g: 'fiber', sugar: 'sugar', sugars: 'sugar', sugar_g: 'sugar', sugars_g: 'sugar',
  sodium: 'sodium', sodium_mg: 'sodium', saturated_fat: 'satFat', sat_fat: 'satFat', satfat: 'satFat', saturated_fat_g: 'satFat',
  cholesterol: 'cholesterol', cholesterol_mg: 'cholesterol',
  source_url: 'url', source: 'url', url: 'url',
  retrieved: 'date', date: 'date', retrieved_date: 'date', source_date: 'date',
};
type Field = 'restaurant' | 'item' | 'variant' | 'serving' | 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'sodium' | 'satFat' | 'cholesterol' | 'url' | 'date';
type Row = Partial<Record<Field, string>>;

export interface ImportPlan {
  /** Valid, new foods ready to add. */
  add: Food[];
  /** Names skipped because the food already exists (in the user's foods or earlier in the file). */
  duplicates: string[];
  /** "Row n: reason" for records that were not imported. */
  errors: string[];
}

const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const keyOf = (k: string) => k.trim().toLowerCase().replace(/[\s-]+/g, '_').replace(/[()]/g, '');

/** Minimal RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

function toRows(text: string): Row[] {
  const t = text.trim();
  if (t.startsWith('[') || t.startsWith('{')) {
    const parsed: unknown = JSON.parse(t);
    const list = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown }).items;
    if (!Array.isArray(list)) throw new Error('JSON must be a list of records, or an object with an "items" list.');
    return list.map((r) => {
      const out: Row = {};
      if (r && typeof r === 'object') for (const [k, v] of Object.entries(r)) {
        const f = ALIASES[keyOf(k)];
        if (f && v !== null && v !== undefined) out[f] = String(v);
      }
      return out;
    });
  }
  const [header, ...body] = parseCsv(t);
  if (!header) return [];
  const fields = header.map((h) => ALIASES[keyOf(h)]);
  if (!fields.includes('restaurant') || !fields.includes('item') || !fields.includes('calories')) {
    throw new Error('The first CSV row must name the columns, including restaurant, item, serving and calories.');
  }
  return body.map((cells) => { const out: Row = {}; fields.forEach((f, i) => { if (f && cells[i] !== undefined) out[f] = cells[i]; }); return out; });
}

/** A nutrient value: a number ≥ 0, or blank / "<1" / "unknown" for unknown. Anything else is an error. */
function amount(v: string | undefined, label: string, errs: string[]): number | null {
  const s = (v ?? '').trim().replace(/\s*(g|mg|kcal|cal)$/i, '');
  if (!s || /^(<\s*1|unknown|n\/?a|-)$/i.test(s)) return null;
  if (!/^\d+(\.\d+)?$/.test(s)) { errs.push(`${label} "${v}" is not a number`); return null; }
  return Number(s);
}

/** The foods a file would add. Existing foods are never changed; invalid or duplicate records are reported, not imported. */
export function planRestaurantImport(text: string, foods: Food[]): ImportPlan {
  const rows = toRows(text);
  if (rows.length > MAX_ROWS) throw new Error(`A file can hold at most ${MAX_ROWS} records.`);
  const plan: ImportPlan = { add: [], duplicates: [], errors: [] };
  const ids = new Set(foods.map((f) => f.id));
  const names = new Set(foods.map((f) => f.name.toLowerCase()));
  rows.forEach((r, i) => {
    const line = `Row ${i + 1}`;
    if (Object.values(r).every((v) => !(v ?? '').trim())) return; // a blank template record
    const errs: string[] = [];
    const restaurant = (r.restaurant ?? '').trim(), item = (r.item ?? '').trim(), variant = (r.variant ?? '').trim(), serving = (r.serving ?? '').trim();
    if (!restaurant) errs.push('restaurant is missing');
    if (!item) errs.push('item is missing');
    if (!serving) errs.push('serving is missing');
    const kcal = amount(r.calories, 'calories', errs);
    if (kcal === null && !errs.some((e) => e.startsWith('calories'))) errs.push('calories are missing');
    const protein = amount(r.protein, 'protein', errs), carbs = amount(r.carbs, 'carbs', errs), fat = amount(r.fat, 'fat', errs);
    const extra: NonNullable<Nutrition['extra']> = {};
    for (const k of ['fiber', 'sugar', 'sodium', 'satFat', 'cholesterol'] as const) { const x = amount(r[k], k, errs); if (x !== null) extra[k] = x; }
    const url = (r.url ?? '').trim(), date = (r.date ?? '').trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) errs.push(`source_url "${url}" is not a web address`);
    if (date && !/^\d{4}-\d{2}(-\d{2})?$/.test(date)) errs.push(`retrieved "${date}" is not a date like 2027-01-31`);
    if (errs.length) { plan.errors.push(`${line}: ${errs.join('; ')}`); return; }

    const label = variant ? `${item}, ${variant}` : item;
    const name = label.toLowerCase().includes(restaurant.toLowerCase()) ? label : `${label} (${restaurant})`;
    // A chain the app knows keeps its id, so imported items sit with its menu, saved foods and filter chip.
    const known = knownChainId(restaurant);
    const key = `${slug(restaurant)}-${slug(label)}`;
    const id = `rest-import-${key}`;
    if (ids.has(id) || names.has(name.toLowerCase())) { plan.duplicates.push(name); return; }
    ids.add(id); names.add(name.toLowerCase());
    plan.add.push({
      id, name, category: 'restaurant', defaultQuantity: 1, defaultUnit: 'serving',
      notes: `1 serving = ${serving}.${url ? ` Source: ${url}` : ''}${date ? ` (${date})` : ''}`,
      nutrition: { per: 1, unit: 'serving', kcal, protein, carbs, fat, ...(Object.keys(extra).length ? { extra } : {}) },
      restaurant: { chain: known ?? restaurant, item: `${IMPORT_PREFIX}${key}`, retrieved: date || 'not recorded' },
    });
  });
  return plan;
}
