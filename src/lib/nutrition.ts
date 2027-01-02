import type { Extras, Food, LogEntry, LoggedNutrition, Macros, MaybeMacros, NutrientKey, Recipe, Slot, Unit, UnitWeight } from '../types';
import { DIARY_EXTRAS, NUTRIENTS, UNITS } from '../types';
import { areCompatible, convert } from './units';
import { uid } from './id';
import { catalogUnitWeights } from './catalog';

// ---------------------------------------------------------------------------
// Nutrition maths. null always means "unknown" and is never summed as 0.
// ---------------------------------------------------------------------------

const UNKNOWN: LoggedNutrition = { kcal: null, protein: null, carbs: null, fat: null, incomplete: false };
const round = (n: number) => Math.round(n * 10) / 10;

/** The food's verified unit weights, else those of its unedited USDA record. */
export function unitWeightsOf(food: Food): UnitWeight[] {
  return food.unitWeights ?? (food.source ? catalogUnitWeights(food.source.fdcId) : []);
}

/**
 * Express an amount in the unit the food's nutrition is given in. Direct when the units are compatible;
 * otherwise only through a verified gram weight (never a guessed density). null when no conversion exists.
 */
export function amountIn(food: Food, quantity: number, unit: Unit, target: Unit): number | null {
  if (areCompatible(unit, target)) return convert(quantity, unit, target);
  if (!areCompatible('g', target)) return null;
  const w = unitWeightsOf(food).find((x) => areCompatible(x.unit, unit));
  return w ? convert(convert(quantity, unit, w.unit) * w.grams, 'g', target) : null;
}

/** Nutrition for an amount of a food. Unknown when the food has no data or the unit can't be converted. */
export function foodNutrition(food: Food | undefined, quantity: number, unit: Unit): LoggedNutrition {
  const n = food?.nutrition;
  const amount = n && food ? amountIn(food, quantity, unit, n.unit) : null;
  if (!n || amount === null) return { ...UNKNOWN };
  const factor = amount / n.per;
  const out: LoggedNutrition = { ...UNKNOWN };
  for (const k of NUTRIENTS) out[k] = n[k] === null ? null : round(n[k]! * factor);
  const extra: Extras = {};
  for (const k of DIARY_EXTRAS) if (n.extra?.[k] !== undefined) extra[k] = round(n.extra[k]! * factor);
  if (Object.keys(extra).length) out.extra = extra;
  return out;
}

/**
 * Nutrition for `servings` of a recipe. A nutrient is unknown only when no ingredient
 * provides it; when some do and others don't, the sum is kept and flagged incomplete.
 */
export function recipeNutrition(recipe: Recipe, servings: number, foodById: Map<string, Food>): LoggedNutrition {
  const sums: Record<NutrientKey, number> = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  const known: Record<NutrientKey, number> = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  // Extras are kept only when every ingredient reports them, so a recipe total is never silently understated.
  const extraSums: Extras = {};
  const extraKnown = Object.fromEntries(DIARY_EXTRAS.map((k) => [k, 0])) as Record<(typeof DIARY_EXTRAS)[number], number>;
  for (const ing of recipe.ingredients) {
    const n = foodNutrition(foodById.get(ing.foodId), ing.quantity, ing.unit);
    for (const k of NUTRIENTS) if (n[k] !== null) { sums[k] += n[k]!; known[k]++; }
    for (const k of DIARY_EXTRAS) if (n.extra?.[k] !== undefined) { extraSums[k] = (extraSums[k] ?? 0) + n.extra[k]!; extraKnown[k]++; }
  }
  const factor = servings / recipe.servings;
  const out: LoggedNutrition = { ...UNKNOWN };
  const extra: Extras = {};
  for (const k of DIARY_EXTRAS) if (recipe.ingredients.length && extraKnown[k] === recipe.ingredients.length) extra[k] = round(extraSums[k]! * factor);
  if (Object.keys(extra).length) out.extra = extra;
  for (const k of NUTRIENTS) {
    if (known[k] === 0) continue;
    out[k] = round(sums[k] * factor);
    if (known[k] < recipe.ingredients.length) out.incomplete = true;
  }
  return out;
}

/** Rescale a logged snapshot (used when editing an entry's amount; never re-reads current food data). */
export function scaleNutrition(n: LoggedNutrition, factor: number): LoggedNutrition {
  const out = { ...n };
  for (const k of NUTRIENTS) out[k] = n[k] === null ? null : round(n[k]! * factor);
  if (n.extra) out.extra = Object.fromEntries(Object.entries(n.extra).map(([k, v]) => [k, round(v * factor)]));
  return out;
}

export function logFood(food: Food, quantity: number, unit: Unit, date: string, slot: Slot): LogEntry {
  return { id: `l-${uid()}`, date, slot, kind: 'food', foodId: food.id, quantity, unit, name: food.name, nutrition: foodNutrition(food, quantity, unit) };
}

export function logRecipe(recipe: Recipe, servings: number, foodById: Map<string, Food>, date: string, slot: Slot): LogEntry {
  return { id: `l-${uid()}`, date, slot, kind: 'recipe', recipeId: recipe.id, servings, name: recipe.name, nutrition: recipeNutrition(recipe, servings, foodById) };
}

/** Change an entry's amount, scaling its own snapshot. */
export function resizeEntry(e: LogEntry, amount: number): LogEntry {
  if (e.kind === 'food') return { ...e, quantity: amount, nutrition: scaleNutrition(e.nutrition, amount / e.quantity) };
  return { ...e, servings: amount, nutrition: scaleNutrition(e.nutrition, amount / e.servings) };
}

/** Units an amount of this food can be logged in with its nutrition calculated (all compatible units when it has none). */
export function supportedUnits(food: Food): Unit[] {
  const n = food.nutrition;
  return n ? UNITS.filter((u) => amountIn(food, 1, u, n.unit) !== null) : UNITS.filter((u) => areCompatible(u, food.defaultUnit));
}

/** The amount offered when a food is picked: one serving for per-serving foods, else the last amount, else its usual amount. */
export function defaultServing(food: Food, last: { quantity: number; unit: Unit } | null): { quantity: number; unit: Unit } {
  const units = supportedUnits(food);
  if (food.nutrition?.unit === 'serving') return { quantity: 1, unit: 'serving' };
  if (last && units.includes(last.unit)) return last;
  if (units.includes(food.defaultUnit)) return { quantity: food.defaultQuantity, unit: food.defaultUnit };
  return food.nutrition ? { quantity: food.nutrition.per, unit: food.nutrition.unit } : { quantity: food.defaultQuantity, unit: food.defaultUnit };
}

/** Food ids of foods logged once without being saved to the user's foods. */
export const ONE_OFF_PREFIX = 'once-';
export const isOneOff = (foodId: string) => foodId.startsWith(ONE_OFF_PREFIX);

export type DiaryExtras = Partial<Record<(typeof DIARY_EXTRAS)[number], number>>;
export interface CustomFoodInput { name: string; serving: string; values: MaybeMacros; extra: DiaryExtras }

/** A food described per serving; unknown values stay null. Saved with `f-` ids, logged once with `once-` ids. */
export function customFood(input: CustomFoodInput, save: boolean): Food {
  const name = input.serving.trim() ? `${input.name.trim()} (${input.serving.trim()})` : input.name.trim();
  const extra = Object.keys(input.extra).length ? { ...input.extra } : undefined;
  return {
    id: `${save ? 'f-' : ONE_OFF_PREFIX}${uid()}`, name, category: 'other', defaultQuantity: 1, defaultUnit: 'serving', custom: true,
    nutrition: { per: 1, unit: 'serving', ...input.values, ...(extra ? { extra } : {}) },
  };
}

/** Amount that nutrition is shown "per" when editing an entry: 100 g / 100 ml, else 1 unit. */
export const perBase = (unit: Unit): number => (areCompatible(unit, 'g') || areCompatible(unit, 'ml') ? 100 : 1);

/** An entry's own snapshot expressed per `perBase` of its unit (unknowns stay unknown). */
export function entryPer(e: LogEntry & { kind: 'food' }): { values: MaybeMacros; extra: DiaryExtras } {
  const f = perBase(e.unit) / e.quantity;
  const values = {} as MaybeMacros;
  for (const k of NUTRIENTS) values[k] = e.nutrition[k] === null ? null : round(e.nutrition[k]! * f);
  const extra: DiaryExtras = {};
  for (const k of DIARY_EXTRAS) if (e.nutrition.extra?.[k] !== undefined) extra[k] = round(e.nutrition.extra[k]! * f);
  return { values, extra };
}

/** Replace one entry's nutrition from per-base values and a new amount. Other entries and foods are untouched. */
export function withEntryNutrition(e: LogEntry & { kind: 'food' }, quantity: number, per: { values: MaybeMacros; extra: DiaryExtras }): LogEntry {
  const f = quantity / perBase(e.unit);
  const nutrition: LoggedNutrition = { ...UNKNOWN };
  for (const k of NUTRIENTS) nutrition[k] = per.values[k] === null ? null : round(per.values[k]! * f);
  const extra: Extras = {};
  for (const k of DIARY_EXTRAS) if (per.extra[k] !== undefined) extra[k] = round(per.extra[k]! * f);
  if (Object.keys(extra).length) nutrition.extra = extra;
  return { ...e, quantity, nutrition };
}

export interface NutrientTotal {
  /** Sum of known values. */
  total: number;
  /** Entries with no value for this nutrient. */
  unknown: number;
  /** Total is a lower bound (some entry is unknown or incomplete). */
  partial: boolean;
}

export function dayTotals(entries: LogEntry[]): Record<NutrientKey, NutrientTotal> {
  const out = {} as Record<NutrientKey, NutrientTotal>;
  for (const k of NUTRIENTS) {
    let total = 0; let unknown = 0; let incomplete = false;
    for (const e of entries) {
      const v = e.nutrition[k];
      if (v === null) unknown++;
      else { total += v; if (e.nutrition.incomplete) incomplete = true; }
    }
    out[k] = { total: round(total), unknown, partial: unknown > 0 || incomplete };
  }
  return out;
}

/** Daily totals for the diary extras (fiber, sugars, sodium); an entry without a value counts as unknown. */
export function extraTotals(entries: LogEntry[]): Record<(typeof DIARY_EXTRAS)[number], NutrientTotal> {
  const out = {} as Record<(typeof DIARY_EXTRAS)[number], NutrientTotal>;
  for (const k of DIARY_EXTRAS) {
    let total = 0; let unknown = 0;
    for (const e of entries) { const v = e.nutrition.extra?.[k]; if (v === undefined) unknown++; else total += v; }
    out[k] = { total: round(total), unknown, partial: unknown > 0 };
  }
  return out;
}

/** Remaining amount toward a goal (negative = over). */
export function remaining(totals: Record<NutrientKey, NutrientTotal>, goals: Macros): Macros {
  const out = {} as Macros;
  for (const k of NUTRIENTS) out[k] = round(goals[k] - totals[k].total);
  return out;
}

/** Local calendar date as YYYY-MM-DD. */
export function isoDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + days));
}

export function formatNutrient(v: number | null): string {
  return v === null ? '—' : String(Math.round(v));
}
