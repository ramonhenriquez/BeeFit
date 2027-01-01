import { describe, expect, it } from 'vitest';
import raw from '../data/starter-usda';
import { LIBRARY_RECIPES } from '../data/recipes';
import { SEED_FOODS, SEED_RECIPES } from '../data/seed';
import { CATALOG } from './catalog';
import { foodNutrition, recipeNutrition } from './nutrition';
import { addLibraryRecipes, applyStarterNutrition, pendingStarterFoods, recipesToOffer, starterFoodUpdate, withRemovedStarter } from './starter';
import { createDefaultData, parseAppData } from './storage';
import { scaleRecipe } from '../pages/Recipes';
import type { AppData } from '../types';

/** Data as an existing user has it: original starter foods without nutrition and the 11 original recipes. */
const legacy = (): AppData => ({ ...createDefaultData(), foods: structuredClone(SEED_FOODS), recipes: structuredClone(SEED_RECIPES) });

describe('starter food reconciliation', () => {
  const map = raw as Record<string, { fdcId: number; unitWeights?: { unit: string; grams: number; label: string }[] }>;

  it('maps 76 starter foods to catalog records, each measure naming its USDA source', () => {
    expect(Object.keys(map)).toHaveLength(76);
    for (const [id, m] of Object.entries(map)) {
      expect(SEED_FOODS.some((f) => f.id === id)).toBe(true);
      expect(CATALOG.some((c) => c.fdcId === m.fdcId)).toBe(true);
      for (const w of m.unitWeights ?? []) expect(w.label).toMatch(/\(.+, FDC \d+\)$/);
    }
    // Foods still awaiting a decision are not mapped.
    for (const id of ['white-fish', 'berries', 'frozen-berries', 'tomato-sauce', 'chicken-stock', 'frozen-veg-mix', 'granola', 'crackers']) expect(map[id]).toBeUndefined();
    // Approved varieties, each stating what the values represent.
    expect(map['ground-beef']).toMatchObject({ fdcId: 2514743, note: expect.stringContaining('90% lean / 10% fat ground beef, raw') });
    expect(map.milk).toMatchObject({ note: expect.stringContaining('2% reduced-fat milk') });
  });

  it('keeps id, name, category, units and price; never touches changed foods', () => {
    const garlic = { ...SEED_FOODS.find((f) => f.id === 'garlic')!, price: { amount: 1, per: 1, unit: 'piece' as const } };
    const u = starterFoodUpdate(garlic)!;
    expect(u).toMatchObject({ id: 'garlic', name: 'Garlic', category: 'vegetables', defaultQuantity: 2, defaultUnit: 'clove', price: garlic.price, source: { fdcId: 1104647 } });
    expect(foodNutrition(u, 1, 'clove').kcal).toBeCloseTo((143 * 3) / 100, 0); // 1 clove = 3 g (SR Legacy)
    expect(starterFoodUpdate({ ...garlic, name: 'Black garlic' })).toBeNull();
    expect(starterFoodUpdate({ ...garlic, custom: true })).toBeNull();
    expect(starterFoodUpdate({ ...u })).toBeNull();
    expect(starterFoodUpdate(SEED_FOODS.find((f) => f.id === 'white-fish')!)).toBeNull();
  });

  it('converts only through verified measures: volume from a spoon weight, counts never guessed', () => {
    const foods = applyStarterNutrition(structuredClone(SEED_FOODS));
    const get = (id: string) => foods.find((f) => f.id === id)!;
    expect(foodNutrition(get('olive-oil'), 1, 'tbsp').fat).toBeCloseTo(13.5, 1);
    expect(foodNutrition(get('olive-oil'), 3, 'tsp').fat).toBeCloseTo(13.5, 1); // via the 1 tsp measure
    expect(foodNutrition(get('eggs'), 2, 'piece').kcal).not.toBeNull();
    // Approved household sizes, each from the USDA record of the same food and named in its label.
    for (const [id, grams, size] of [['carrot', 61, '1 medium'], ['tomato', 123, '1 medium whole'], ['zucchini', 196, '1 medium'],
      ['green-onion', 15, '1 medium'], ['lemon', 84, '1 fruit (2-3/8" dia)'], ['tortillas', 49, '1 tortilla']] as const) {
      expect(get(id).unitWeights, id).toEqual([expect.objectContaining({ unit: 'piece', grams, label: expect.stringContaining(size) })]);
      expect(get(id).notes, id).toContain(`${grams} g`);
    }
    expect(foodNutrition(get('milk'), 236.5882365, 'ml').kcal).toBeCloseTo(get('milk').nutrition!.kcal! * 2.45, 1); // USDA 1 cup (236.6 ml) = 245 g
    expect(foodNutrition(get('butter'), 1, 'tbsp').kcal).toBeCloseTo(get('butter').nutrition!.kcal! * 0.142, 1); // 1 tbsp = 14.2 g
    for (const [id, unit] of [['bell-pepper', 'piece'], ['apple', 'piece'], ['bread', 'slice'], ['turkey-slices', 'slice'], ['black-pepper', 'pinch']] as const)
      expect(foodNutrition(get(id), 1, unit).kcal, id).toBeNull(); // not approved or no USDA weight
    expect(foodNutrition(get('salt'), 1, 'pinch').kcal).toBeNull();
    expect(foodNutrition(get('white-rice'), 100, 'g').kcal).toBeGreaterThan(300); // dry rice, not cooked
  });

  it('offers the update only for unchanged starter foods, and logged entries keep their snapshot', () => {
    const d = legacy();
    d.log = [{ id: 'l', date: '2026-12-01', slot: 'lunch', kind: 'food', foodId: 'eggs', name: 'Eggs', quantity: 2, unit: 'piece', nutrition: { kcal: null, protein: null, carbs: null, fat: null, incomplete: false } }];
    expect(pendingStarterFoods(d.foods)).toHaveLength(76);
    const after = { ...d, foods: applyStarterNutrition(d.foods) };
    expect(pendingStarterFoods(after.foods)).toHaveLength(0);
    expect(after.log).toEqual(d.log);
    expect(after.foods.map((f) => f.id)).toEqual(d.foods.map((f) => f.id));
    expect(parseAppData(JSON.parse(JSON.stringify(after))).foods).toEqual(after.foods);
  });
});

describe('recipe library', () => {
  const data = createDefaultData();
  const byId = new Map(data.foods.map((f) => [f.id, f]));

  it('has about 100 distinct recipes in total with tags, steps and prep time', () => {
    expect(LIBRARY_RECIPES).toHaveLength(90);
    expect(data.recipes).toHaveLength(101);
    const names = data.recipes.map((r) => r.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(data.recipes.map((r) => r.id)).size).toBe(data.recipes.length);
    for (const r of LIBRARY_RECIPES) {
      expect(r.tags?.length).toBeGreaterThan(0);
      expect(r.instructions?.split('\n').length).toBeGreaterThan(0);
      expect(r.prepMinutes).toBeGreaterThan(0);
    }
    for (const t of ['breakfast', 'main', 'side', 'snack', 'meal-prep']) expect(LIBRARY_RECIPES.filter((r) => r.tags!.includes(t as never)).length).toBeGreaterThanOrEqual(10);
  });

  it('calculates complete nutrition for every library recipe from its ingredients', () => {
    for (const r of data.recipes.filter((x) => LIBRARY_RECIPES.some((l) => l.id === x.id))) {
      for (const i of r.ingredients) expect(byId.has(i.foodId), `${r.id} ${i.foodId}`).toBe(true);
      const n = recipeNutrition(r, 1, byId);
      expect(n.incomplete, r.id).toBe(false);
      expect(n.kcal, r.id).toBeGreaterThan(0);
    }
  });

  it('original recipes with unverified ingredients show nutrition as incomplete, never as zero', () => {
    const n = recipeNutrition(data.recipes.find((r) => r.id === 'r-yogurt-parfait')!, 1, byId);
    expect(n.incomplete).toBe(true);
  });

  it('new users get a valid backup that round-trips', () => {
    expect(parseAppData(JSON.parse(JSON.stringify(data)))).toEqual(data);
  });
});

describe('offering library recipes to existing users', () => {
  it('adds missing recipes once, adopting USDA ingredients without duplicating foods', () => {
    const d = legacy();
    const offer = recipesToOffer(d);
    expect(offer).toHaveLength(90);
    const added = addLibraryRecipes(d, offer);
    expect(added.recipes).toHaveLength(101);
    expect(added.recipes.slice(0, 11)).toEqual(d.recipes);
    expect(new Set(added.foods.map((f) => f.id)).size).toBe(added.foods.length);
    expect(recipesToOffer(added)).toHaveLength(0);
    expect(addLibraryRecipes(added, recipesToOffer(added)).foods).toHaveLength(added.foods.length);
  });

  it('never brings back deleted starter recipes or needs deleted starter foods', () => {
    let d = addLibraryRecipes(legacy(), recipesToOffer(legacy()));
    d = withRemovedStarter({ ...d, recipes: d.recipes.filter((r) => r.id !== 'r-guacamole') }, 'r-guacamole');
    expect(recipesToOffer(d)).toHaveLength(0);
    const noBacon = { ...legacy(), foods: legacy().foods.filter((f) => f.id !== 'bacon') };
    expect(recipesToOffer(noBacon).some((r) => r.ingredients.some((i) => i.foodId === 'bacon'))).toBe(false);
    expect(withRemovedStarter(d, 'r-my-own').removedStarters).toEqual(['r-guacamole']);
  });

  it('reuses an existing copy of a USDA food, even under another id', () => {
    const d = legacy();
    const mine = { id: 'my-butter', name: 'My butter', category: 'dairy' as const, defaultQuantity: 1, defaultUnit: 'tbsp' as const, source: { dataset: 'sr_legacy' as const, fdcId: 173410, version: '2018-04' } };
    const added = addLibraryRecipes({ ...d, foods: [...d.foods, mine] }, recipesToOffer(d));
    expect(added.foods.some((f) => f.id === 'usda-173410')).toBe(false);
    expect(added.recipes.some((r) => r.ingredients.some((i) => i.foodId === 'my-butter'))).toBe(true);
  });
});

describe('scaling', () => {
  it('scales servings and every quantity without changing units', () => {
    const r = LIBRARY_RECIPES.find((x) => x.id === 'r-turkey-bean-chili')!;
    const s = scaleRecipe(r, 3);
    expect(s.servings).toBe(3);
    expect(s.ingredients.map((i) => [i.quantity, i.unit])).toEqual(r.ingredients.map((i) => [i.quantity / 2, i.unit]));
    expect(r.servings).toBe(6);
  });
});
