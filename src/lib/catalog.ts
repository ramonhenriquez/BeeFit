import raw from '../data/usda-catalog';
import type { Category, Extras, Food, FoodSource, LogEntry, Unit, UnitWeight } from '../types';
import { chainDisplayName, chainOf, findAdoptedRestaurant, RESTAURANT_ITEMS, restaurantName, restaurantSearchText, type RestaurantItem } from './restaurants';

// ---------------------------------------------------------------------------
// Bundled USDA catalog. It is read-only reference data and never stored as a
// whole. A catalog food is copied into the user's foods (stable id
// `usda-<fdcId>`) the first time it is used, so recipes, diary, pantry and
// grocery keep working on ordinary Food records and backups stay complete.
// ---------------------------------------------------------------------------

type Core = { kcal: number; protein: number; carbs: number; fat: number };
export interface CatalogFood {
  fdcId: number;
  dataset: 'ff' | 'sr';
  name: string;
  usda: string;
  category: Category;
  state: 'raw' | 'cooked' | null;
  /** Per 100 g. Missing keys are unknown. */
  n: Core & Extras;
  portions?: [string, number][];
}
interface Catalog { source: string; basis: string; datasets: Record<'ff' | 'sr', { name: string; version: string }>; foods: CatalogFood[] }

const catalog = raw as Catalog;
export const CATALOG: readonly CatalogFood[] = catalog.foods;
export const CATALOG_SOURCE = catalog.source;
export const CATALOG_DATASETS = catalog.datasets;

const DATASET: Record<CatalogFood['dataset'], FoodSource['dataset']> = { ff: 'foundation', sr: 'sr_legacy' };
export const SOURCE_LABEL: Record<FoodSource['dataset'], string> = { foundation: 'USDA Foundation Foods', sr_legacy: 'USDA SR Legacy' };

export const catalogId = (fdcId: number) => `usda-${fdcId}`;

const VOLUME_WORDS: Record<string, Unit> = { cup: 'cup', cups: 'cup', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tsp: 'tsp', teaspoon: 'tsp', 'fl oz': 'fl_oz' };
/**
 * Volume weights from a USDA household measure that is exactly "<amount> <volume unit>" (e.g. "1 tbsp", "2 tablespoon").
 * Measures with a modifier ("1 cup, chopped") or a count ("1 medium") are left out: their meaning is not a plain volume.
 */
export function volumeWeights(portions: [string, number][] | undefined): UnitWeight[] {
  const out: UnitWeight[] = [];
  for (const [label, grams] of portions ?? []) {
    const m = /^(\d+(?:\.\d+)?) (cups?|tbsp|tablespoons?|tsp|teaspoon|fl oz)$/.exec(label.trim());
    if (!m) continue;
    const unit = VOLUME_WORDS[m[2]];
    if (!out.some((w) => w.unit === unit)) out.push({ unit, grams: Math.round((grams / Number(m[1])) * 1000) / 1000, label: `${label} = ${grams} g` });
  }
  // Prefer the smallest measure: it is the one used for spoons of sauces, oils and spices.
  const order: Unit[] = ['tsp', 'tbsp', 'fl_oz', 'cup'];
  return out.sort((a, b) => order.indexOf(a.unit) - order.indexOf(b.unit));
}
const weightCache = new Map<number, UnitWeight[]>();
export function catalogUnitWeights(fdcId: number): UnitWeight[] {
  if (!weightCache.has(fdcId)) weightCache.set(fdcId, volumeWeights(CATALOG.find((c) => c.fdcId === fdcId)?.portions));
  return weightCache.get(fdcId)!;
}
/** Raw foods are labelled; cooked names always say how they were cooked. */
export const catalogName = (c: CatalogFood) => (c.state === 'raw' ? `${c.name} (raw)` : c.name);

export function catalogToFood(c: CatalogFood): Food {
  const { kcal, protein, carbs, fat, ...extra } = c.n;
  const food: Food = {
    id: catalogId(c.fdcId), name: catalogName(c), category: c.category, defaultQuantity: 100, defaultUnit: 'g',
    nutrition: { per: 100, unit: 'g', kcal, protein, carbs, fat, ...(Object.keys(extra).length ? { extra } : {}) },
    source: { dataset: DATASET[c.dataset], fdcId: c.fdcId, version: catalog.datasets[c.dataset].version },
  };
  if (c.portions?.length) food.portions = c.portions.map(([label, grams]) => ({ label: label.replace(/\bRACC\b/, 'serving (RACC)'), grams }));
  return food;
}

/** The user's copy of a catalog food, if any (edited copies keep the stable id). */
export const findAdopted = (foods: Food[], fdcId: number) => foods.find((f) => f.id === catalogId(fdcId) || f.source?.fdcId === fdcId);

/** Foods with the catalog item present exactly once. An existing copy is never replaced. */
export function adoptCatalogFood(foods: Food[], fdcId: number): { foods: Food[]; food: Food } {
  const existing = findAdopted(foods, fdcId);
  if (existing) return { foods, food: existing };
  const c = CATALOG.find((x) => x.fdcId === fdcId);
  if (!c) throw new Error(`Unknown catalog food ${fdcId}`);
  const food = catalogToFood(c);
  return { foods: [...foods, food], food };
}

export type SearchHit = { kind: 'mine'; food: Food } | { kind: 'catalog'; item: CatalogFood } | { kind: 'restaurant'; item: RestaurantItem };

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9%]+/).filter(Boolean);
function score(name: string, extra: string, terms: string[]): number {
  const n = name.toLowerCase(); const all = `${n} ${extra.toLowerCase()}`;
  if (!terms.every((t) => all.includes(t))) return -1;
  let s = 0;
  if (n.startsWith(terms[0])) s += 4;
  for (const t of terms) if (words(n).some((w) => w.startsWith(t))) s += 2; else if (n.includes(t)) s += 1;
  return s;
}

/** A food linked to a catalog record also matches that record's names, so every catalog food stays findable. */
function linkedText(f: Food): string {
  if (f.restaurant) { const c = chainOf(f.restaurant.chain); return c ? `${c.name} ${c.aliases ?? ''}` : chainDisplayName(f.restaurant.chain); }
  const c = f.source && CATALOG_BY_ID().get(f.source.fdcId);
  return c ? `${catalogName(c)} ${c.usda}` : '';
}
let byId: Map<number, (typeof CATALOG)[number]> | null = null;
const CATALOG_BY_ID = () => (byId ??= new Map(CATALOG.map((c) => [c.fdcId, c])));

/** Whether one of the user's foods matches a search, by its name, notes or linked USDA record. An empty query matches. */
export function foodMatches(f: Food, query: string): boolean {
  const terms = words(query);
  return !terms.length || score(f.name, `${f.notes ?? ''} ${linkedText(f)}`, terms) >= 0;
}

/** Search the user's foods and the catalog. Catalog items already added appear once, as the user's food. */
export function searchFoods(query: string, foods: Food[], limit = 12): SearchHit[] {
  const terms = words(query);
  if (!terms.length) return [];
  const adopted = new Set(foods.map((f) => f.source?.fdcId ?? Number(f.id.startsWith('usda-') ? f.id.slice(5) : NaN)));
  const hits: { hit: SearchHit; s: number; name: string }[] = [];
  for (const f of foods) { const s = score(f.name, `${f.notes ?? ''} ${linkedText(f)}`, terms); if (s >= 0) hits.push({ hit: { kind: 'mine', food: f }, s: s + (f.favorite ? 3 : 1), name: f.name }); }
  for (const c of CATALOG) {
    if (adopted.has(c.fdcId)) continue;
    const s = score(catalogName(c), c.usda, terms);
    if (s >= 0) hits.push({ hit: { kind: 'catalog', item: c }, s, name: catalogName(c) });
  }
  // Restaurant menu items, searchable by item and restaurant name; ones already added appear as the user's food.
  for (const r of RESTAURANT_ITEMS) {
    const name = restaurantName(r);
    const s = score(name, restaurantSearchText(r), terms);
    if (s < 0 || findAdoptedRestaurant(foods, r.id)) continue;
    // Menu items rank after plain foods unless the search names the restaurant.
    const chain = chainOf(r.chain); const chainText = `${chain?.name ?? ''} ${chain?.aliases ?? ''}`.toLowerCase();
    hits.push({ hit: { kind: 'restaurant', item: r }, s: terms.some((t) => chainText.includes(t)) ? s : s - 3, name });
  }
  return hits.sort((a, b) => b.s - a.s || a.name.length - b.name.length || a.name.localeCompare(b.name)).slice(0, limit).map((h) => h.hit);
}

/** Most recently logged food ids, newest first. Derived from the diary, so nothing extra is stored. */
export function recentFoodIds(log: LogEntry[], limit = 6): string[] {
  const out: string[] = [];
  const sorted = log.map((e, i) => ({ e, i })).sort((a, b) => b.e.date.localeCompare(a.e.date) || b.i - a.i);
  for (const { e } of sorted) {
    if (e.kind === 'food' && !out.includes(e.foodId)) out.push(e.foodId);
    if (out.length >= limit) break;
  }
  return out;
}

/** The amount and unit most recently logged for a food, used to suggest the next serving. */
export function lastServing(log: LogEntry[], foodId: string): { quantity: number; unit: Unit } | null {
  let best: { date: string; quantity: number; unit: Unit } | null = null;
  // Later entries win ties on the same date (the log is kept in the order entries were added).
  for (const e of log) if (e.kind === 'food' && e.foodId === foodId && (!best || e.date >= best.date)) best = { date: e.date, quantity: e.quantity, unit: e.unit };
  return best && { quantity: best.quantity, unit: best.unit };
}
