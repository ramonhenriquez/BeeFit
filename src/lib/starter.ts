import raw from '../data/starter-usda';
import { SEED_FOODS, SEED_RECIPES } from '../data/seed';
import { LIBRARY_RECIPES, ORIGINAL_TAGS } from '../data/recipes';
import type { AppData, Food, Recipe, RecipeTag, UnitWeight } from '../types';
import { adoptCatalogFood, CATALOG, catalogToFood } from './catalog';

// ---------------------------------------------------------------------------
// Built-in content that reaches existing users only when they choose it:
// verified USDA values for the original starter foods, and the recipe library.
// Nothing here runs on load, overwrites a user's change or brings back something deleted.
// ---------------------------------------------------------------------------

type StarterEntry = { fdcId: number; note?: string; unitWeights?: UnitWeight[] };
const STARTER_USDA = raw as Record<string, StarterEntry>;
const SEED_NAMES = new Map(SEED_FOODS.map((f) => [f.id, f.name]));

/**
 * The starter food with its verified USDA nutrition, or null when there is no verified match or the
 * user has changed the food (renamed, given values, or edited). Id, name, category, units and price are kept.
 */
export function starterFoodUpdate(food: Food): Food | null {
  const m = STARTER_USDA[food.id];
  if (!m || food.nutrition || food.source || food.custom || SEED_NAMES.get(food.id) !== food.name) return null;
  const item = CATALOG.find((c) => c.fdcId === m.fdcId);
  if (!item) return null;
  const usda = catalogToFood(item);
  return {
    ...food,
    nutrition: usda.nutrition, source: usda.source,
    ...(usda.portions ? { portions: usda.portions } : {}),
    ...(m.unitWeights ? { unitWeights: m.unitWeights.map((w) => ({ ...w })) } : {}),
    ...(!food.notes && m.note ? { notes: m.note } : {}),
  };
}

export const pendingStarterFoods = (foods: Food[]): Food[] => foods.filter((f) => starterFoodUpdate(f) !== null);
export const applyStarterNutrition = (foods: Food[]): Food[] => foods.map((f) => starterFoodUpdate(f) ?? f);

const ORIGINAL_IDS = new Set(SEED_RECIPES.map((r) => r.id));
const LIBRARY_IDS = new Set(LIBRARY_RECIPES.map((r) => r.id));
export const isStarterRecipe = (id: string) => ORIGINAL_IDS.has(id) || LIBRARY_IDS.has(id);
export const recipeTags = (r: Recipe): RecipeTag[] => r.tags ?? ORIGINAL_TAGS[r.id] ?? [];

/**
 * Library recipes this user doesn't have: never added, never deleted, and whose starter foods still exist
 * (a recipe needing a food the user deleted is not offered, so the food is not brought back).
 */
export function recipesToOffer(data: AppData): Recipe[] {
  const have = new Set(data.recipes.map((r) => r.id));
  const removed = new Set(data.removedStarters ?? []);
  const foods = new Set(data.foods.map((f) => f.id));
  return LIBRARY_RECIPES.filter((r) => !have.has(r.id) && !removed.has(r.id)
    && r.ingredients.every((i) => i.foodId.startsWith('usda-') || foods.has(i.foodId)));
}

/** Add library recipes, adding each USDA ingredient to the user's foods once (an existing copy is reused, never replaced). */
export function addLibraryRecipes(data: AppData, recipes: Recipe[]): AppData {
  let foods = data.foods;
  const added = recipes.map((r) => ({
    ...r, tags: r.tags ? [...r.tags] : undefined,
    ingredients: r.ingredients.map((i) => {
      if (!i.foodId.startsWith('usda-')) return { ...i };
      const res = adoptCatalogFood(foods, Number(i.foodId.slice(5)));
      foods = res.foods;
      return { ...i, foodId: res.food.id };
    }),
  }));
  return { ...data, foods, recipes: [...data.recipes, ...added] };
}

/** Remember a deleted built-in recipe so it is never offered again. */
export function withRemovedStarter(data: AppData, id: string): AppData {
  if (!isStarterRecipe(id) || data.removedStarters?.includes(id)) return data;
  return { ...data, removedStarters: [...(data.removedStarters ?? []), id] };
}

export { LIBRARY_RECIPES };
