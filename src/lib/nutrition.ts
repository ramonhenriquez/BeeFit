import type { Food, LogEntry, LoggedNutrition, Macros, NutrientKey, Recipe, Slot, Unit } from '../types';
import { NUTRIENTS } from '../types';
import { areCompatible, convert } from './units';
import { uid } from './id';

// ---------------------------------------------------------------------------
// Nutrition maths. null always means "unknown" and is never summed as 0.
// ---------------------------------------------------------------------------

const UNKNOWN: LoggedNutrition = { kcal: null, protein: null, carbs: null, fat: null, incomplete: false };
const round = (n: number) => Math.round(n * 10) / 10;

/** Nutrition for an amount of a food. Unknown when the food has no data or the unit can't be converted. */
export function foodNutrition(food: Food | undefined, quantity: number, unit: Unit): LoggedNutrition {
  const n = food?.nutrition;
  if (!n || !areCompatible(unit, n.unit)) return { ...UNKNOWN };
  const factor = convert(quantity, unit, n.unit) / n.per;
  const out = { ...UNKNOWN };
  for (const k of NUTRIENTS) out[k] = n[k] === null ? null : round(n[k]! * factor);
  return out;
}

/**
 * Nutrition for `servings` of a recipe. A nutrient is unknown only when no ingredient
 * provides it; when some do and others don't, the sum is kept and flagged incomplete.
 */
export function recipeNutrition(recipe: Recipe, servings: number, foodById: Map<string, Food>): LoggedNutrition {
  const sums: Record<NutrientKey, number> = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  const known: Record<NutrientKey, number> = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const ing of recipe.ingredients) {
    const n = foodNutrition(foodById.get(ing.foodId), ing.quantity, ing.unit);
    for (const k of NUTRIENTS) if (n[k] !== null) { sums[k] += n[k]!; known[k]++; }
  }
  const factor = servings / recipe.servings;
  const out = { ...UNKNOWN };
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
