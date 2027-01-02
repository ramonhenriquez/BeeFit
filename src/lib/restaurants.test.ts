import { describe, expect, it } from 'vitest';
import { searchFoods } from './catalog';
import { aggregateIngredients } from './grocery';
import { foodNutrition, logFood } from './nutrition';
import {
  adoptRestaurantFood, findAdoptedRestaurant, isRestaurantFood, RESTAURANT_CHAINS, restaurantChainName, RESTAURANT_ITEMS, restaurantItem, restaurantSourceLine, restaurantToFood,
} from './restaurants';
import { createDefaultData, parseAppData } from './storage';
import { asVersion } from '../test/legacy';
import type { AppData, Food, Recipe } from '../types';

const sandwich = restaurantItem('mcdonalds-170720')!; // Big Mac, USDA FDC 170720

// A food saved from the Chick-fil-A menu an earlier version bundled, as it sits in someone's data
// (placeholder values: the chain's published data is not distributed).
const savedCfa: Food = {
  id: 'rest-cfa-chick-fil-a-chicken-sandwich', name: 'Chick-fil-A Chicken Sandwich', category: 'restaurant', defaultQuantity: 1, defaultUnit: 'serving',
  notes: '1 serving = 183 g.', favorite: true,
  nutrition: { per: 1, unit: 'serving', kcal: 100, protein: 10, carbs: 10, fat: 2, extra: { sodium: 300 } },
  restaurant: { chain: 'chick-fil-a', item: 'cfa-chick-fil-a-chicken-sandwich', retrieved: '2027-01-02' },
};

describe('bundled restaurant library', () => {
  it('bundles only public-domain USDA per-serving values, with their source, for offline use', () => {
    expect(RESTAURANT_CHAINS.map((c) => c.name)).toEqual(["McDonald's", "Wendy's", 'Burger King', 'Taco Bell', 'Subway', 'Popeyes', "Domino's", 'KFC']);
    for (const c of RESTAURANT_CHAINS) {
      expect(c.usda, c.name).toBe(true);
      expect(c.url).toMatch(/^https:\/\/fdc\.nal\.usda\.gov\//);
      expect(c.retrieved).toBe('2018-04');
      expect(RESTAURANT_ITEMS.filter((i) => i.chain === c.id).length, c.name).toBeGreaterThanOrEqual(8);
    }
    expect(RESTAURANT_ITEMS).toHaveLength(148);
    expect(RESTAURANT_ITEMS.every((i) => typeof i.fdcId === 'number')).toBe(true);
    expect(new Set(RESTAURANT_ITEMS.map((i) => i.id)).size).toBe(RESTAURANT_ITEMS.length);
    for (const i of RESTAURANT_ITEMS) {
      expect(RESTAURANT_CHAINS.some((c) => c.id === i.chain), i.id).toBe(true);
      expect(i.n.kcal, i.id).toBeGreaterThanOrEqual(0);
      expect(i.serving, i.id).toBeTruthy();
    }
    expect(sandwich).toMatchObject({ serving: '1 item 7.6 oz (219 g)', n: { kcal: 563, protein: 25.8, carbs: 44, fat: 32.9, sodium: 1007 } });
  });

  it('includes every standard McGriddles, with USDA values scaled to the USDA serving weight', () => {
    const griddles = RESTAURANT_ITEMS.filter((i) => i.chain === 'mcdonalds' && /McGriddles/.test(i.name));
    expect(griddles.map((i) => i.name).sort()).toEqual(['Bacon, Egg & Cheese McGriddles', 'Sausage McGriddles', 'Sausage, Egg & Cheese McGriddles']);
    // SR Legacy FDC 172059: 312 kcal per 100 g; USDA measure "1 item" = 135 g.
    expect(restaurantItem('mcdonalds-172059')).toMatchObject({ fdcId: 172059, grams: 135, serving: '1 item (135 g)', n: { kcal: 421 } });
    for (const i of RESTAURANT_ITEMS.filter((x) => x.fdcId)) expect(i.serving, i.id).toMatch(/\(\d+(\.\d+)? g\)$/);
    // Sizes are separate items.
    expect(RESTAURANT_ITEMS.filter((i) => i.chain === 'mcdonalds' && i.name.startsWith('French fries')).map((i) => i.name)).toEqual(['French fries, kids', 'French fries, small', 'French fries, medium', 'French fries, large']);
    const f = restaurantToFood(restaurantItem('mcdonalds-172059')!);
    expect(restaurantSourceLine(f)).toBe("USDA lab analysis of McDonald's (SR Legacy, FDC 172059) · 1 serving = 1 item (135 g)");
  });

  it('is searchable without the apostrophe', () => {
    expect(searchFoods('mcdonalds mcgriddles', [], 10).map((h) => (h.kind === 'restaurant' ? h.item.chain : ''))).toEqual(['mcdonalds', 'mcdonalds', 'mcdonalds']);
    expect(searchFoods('dominos pepperoni', [], 5)[0]).toMatchObject({ kind: 'restaurant', item: { chain: 'dominos' } });
  });

  it('no longer offers the Chick-fil-A or Five Guys menus', () => {
    expect(RESTAURANT_ITEMS.some((i) => /^(cfa|fg)-/.test(i.id))).toBe(false);
    for (const q of ['chick-fil-a', 'five guys']) {
      expect(searchFoods(q, [], 50).some((h) => h.kind === 'restaurant' && ['chick-fil-a', 'five-guys'].includes(h.item.chain))).toBe(false);
    }
  });
});

describe('restaurant foods', () => {
  it('log by serving, including fractions; other units are not guessed', () => {
    const f = restaurantToFood(sandwich);
    expect(f).toMatchObject({ id: 'rest-mcdonalds-170720', category: 'restaurant', defaultQuantity: 1, defaultUnit: 'serving', restaurant: { chain: 'mcdonalds', item: sandwich.id } });
    expect(foodNutrition(f, 1, 'serving')).toMatchObject({ kcal: 563, protein: 25.8, carbs: 44, fat: 32.9, extra: { sodium: 1007 } });
    expect(foodNutrition(f, 0.5, 'serving')).toMatchObject({ kcal: 281.5, carbs: 22 });
    expect(foodNutrition(f, 2, 'serving').kcal).toBe(1126);
    expect(foodNutrition(f, 100, 'g').kcal).toBeNull();
  });

  it('is found by restaurant name and menu item, and added only once', () => {
    const byChain = searchFoods('burger king', [], 100);
    expect(byChain.length).toBe(24);
    expect(byChain.every((h) => h.kind === 'restaurant' && h.item.chain === 'burger-king')).toBe(true);
    const hits = searchFoods("mcdonald's big mac", []);
    expect(hits[0]).toMatchObject({ kind: 'restaurant', item: { id: sandwich.id } });
    expect(searchFoods('large onion rings', [])[0]).toMatchObject({ kind: 'restaurant', item: { id: 'burger-king-170771-large' } });

    const { foods, food } = adoptRestaurantFood([], sandwich.id);
    expect(adoptRestaurantFood(foods, sandwich.id).foods).toBe(foods);
    const again = searchFoods("mcdonald's big mac", foods);
    expect(again.filter((h) => (h.kind === 'mine' ? h.food.id : h.kind === 'restaurant' ? `rest-${h.item.id}` : '') === food.id)).toEqual([{ kind: 'mine', food }]);
    // An edited copy keeps its link, so it is never added a second time.
    const edited = [{ ...food, id: 'x', name: 'My sandwich' }];
    expect(findAdoptedRestaurant(edited, sandwich.id)?.id).toBe('x');
  });

  it('diary snapshots keep their values when the food is later edited', () => {
    const f = restaurantToFood(sandwich);
    const entry = logFood(f, 1.5, 'serving', '2027-01-02', 'lunch');
    expect(entry.nutrition).toMatchObject({ kcal: 844.5 });
    const changed = { ...f, nutrition: { ...f.nutrition!, kcal: 1 } };
    expect(logFood(changed, 1.5, 'serving', '2027-01-02', 'lunch').nutrition.kcal).toBe(1.5);
    expect(entry.nutrition.kcal).toBe(844.5);
  });

  it('never becomes a grocery line, even in an imported recipe', () => {
    const f = restaurantToFood(sandwich);
    const base = createDefaultData();
    const recipe: Recipe = { ...base.recipes[0], id: 'mixed', ingredients: [...base.recipes[0].ingredients, { foodId: f.id, quantity: 1, unit: 'serving' }] };
    const { lines } = aggregateIngredients([{ id: 's', recipeId: 'mixed', servings: recipe.servings }], [recipe], [...base.foods, f]);
    expect(lines.some((l) => l.foodId === f.id)).toBe(false);
    expect(lines.length).toBe(base.recipes[0].ingredients.length);
    expect(isRestaurantFood(f)).toBe(true);
  });
});

describe('foods saved from a formerly bundled menu', () => {
  it('stay in the data unchanged and keep working: name, source, search, serving maths, grocery exclusion', () => {
    const d: AppData = { ...createDefaultData(), foods: [...createDefaultData().foods, savedCfa], log: [logFood(savedCfa, 0.5, 'serving', '2027-01-01', 'lunch')] };
    const loaded = parseAppData(JSON.parse(JSON.stringify(d)));
    expect(loaded.foods[loaded.foods.length - 1]).toEqual(savedCfa);
    expect(loaded.log).toEqual(d.log);
    expect(restaurantChainName(savedCfa)).toBe('Chick-fil-A');
    expect(restaurantSourceLine(savedCfa)).toBe('Saved from Chick-fil-A published US nutrition, retrieved 2027-01-02 · 1 serving = 183 g');
    expect(searchFoods('chick-fil-a sandwich', loaded.foods, 5)[0]).toMatchObject({ kind: 'mine', food: { id: savedCfa.id } });
    expect(foodNutrition(savedCfa, 0.5, 'serving')).toMatchObject({ kcal: 50, protein: 5 });
    expect(isRestaurantFood(savedCfa)).toBe(true);
  });
});

describe('persistence', () => {
  it('round-trips restaurant foods, favorites and snapshots in a version 6 backup', () => {
    const d: AppData = createDefaultData();
    const f = { ...restaurantToFood(sandwich), favorite: true };
    d.foods = [...d.foods, f];
    d.log = [logFood(f, 0.5, 'serving', '2027-01-02', 'dinner')];
    const parsed = parseAppData(JSON.parse(JSON.stringify(d)));
    expect(parsed.version).toBe(6);
    expect(parsed.foods[parsed.foods.length - 1]).toEqual(f);
    expect(parsed.log).toEqual(d.log);
  });

  it('keeps loading version 4 backups, and rejects restaurant data labelled with an older version', () => {
    const v4 = asVersion(createDefaultData(), 4);
    expect(parseAppData(JSON.parse(JSON.stringify(v4))).foods).toEqual(createDefaultData().foods);
    const bad = { ...v4, foods: [...(v4.foods as Food[]), restaurantToFood(sandwich)] };
    expect(() => parseAppData(JSON.parse(JSON.stringify(bad)))).toThrow(/not supported|does not support/);
  });
});
