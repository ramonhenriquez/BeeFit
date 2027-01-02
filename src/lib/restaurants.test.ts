import { describe, expect, it } from 'vitest';
import { searchFoods } from './catalog';
import { aggregateIngredients } from './grocery';
import { foodNutrition, logFood } from './nutrition';
import {
  adoptRestaurantFood, findAdoptedRestaurant, isRestaurantFood, RESTAURANT_CHAINS, RESTAURANT_ITEMS, restaurantItem, restaurantSourceLine, restaurantToFood,
} from './restaurants';
import { createDefaultData, parseAppData } from './storage';
import type { AppData, Recipe } from '../types';

const sandwich = restaurantItem('cfa-chick-fil-a-chicken-sandwich')!;

describe('bundled restaurant library', () => {
  it('ships official per-serving values with source and retrieval date, bundled for offline use', () => {
    expect(RESTAURANT_CHAINS.map((c) => c.name)).toEqual(['Chick-fil-A', 'Five Guys', "McDonald's", "Wendy's", 'Burger King', 'Taco Bell', 'Subway', 'Popeyes', "Domino's", 'KFC']);
    for (const c of RESTAURANT_CHAINS) {
      expect(c.url).toMatch(c.usda ? /^https:\/\/fdc\.nal\.usda\.gov\// : /^https:\/\/(www\.)?(chick-fil-a|fiveguys)\.com\//);
      expect(c.retrieved).toMatch(/^\d{4}-\d{2}(-\d{2})?$/);
      expect(RESTAURANT_ITEMS.filter((i) => i.chain === c.id).length, c.name).toBeGreaterThanOrEqual(8);
    }
    expect(RESTAURANT_ITEMS.length).toBeGreaterThanOrEqual(250);
    expect(new Set(RESTAURANT_ITEMS.map((i) => i.id)).size).toBe(RESTAURANT_ITEMS.length);
    for (const i of RESTAURANT_ITEMS) {
      expect(RESTAURANT_CHAINS.some((c) => c.id === i.chain), i.id).toBe(true);
      expect(i.n.kcal, i.id).toBeGreaterThanOrEqual(0);
      expect(i.serving, i.id).toBeTruthy();
    }
    // Values as published (Chick-fil-A US nutrition).
    expect(sandwich).toMatchObject({ serving: '183 g', n: { kcal: 420, protein: 29, carbs: 41, fat: 16, sodium: 1470 } });
    // Sizes are separate items.
    expect(RESTAURANT_ITEMS.filter((i) => /Chick-fil-A Waffle Potato Fries$/.test(i.name)).map((i) => i.name.split(' ')[0])).toEqual(['Small', 'Medium', 'Large']);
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

  it('keeps values printed as "<1" unknown instead of guessing', () => {
    expect(restaurantItem('fg-bbq-sauce')!.n).toMatchObject({ kcal: 49, protein: null, carbs: 15 });
    expect(restaurantItem('fg-bbq-sauce')!.n.fiber).toBeUndefined();
  });
});

describe('restaurant foods', () => {
  it('log by serving, including fractions; other units are not guessed', () => {
    const f = restaurantToFood(sandwich);
    expect(f).toMatchObject({ id: 'rest-cfa-chick-fil-a-chicken-sandwich', category: 'restaurant', defaultQuantity: 1, defaultUnit: 'serving', restaurant: { chain: 'chick-fil-a', item: sandwich.id } });
    expect(foodNutrition(f, 1, 'serving')).toMatchObject({ kcal: 420, protein: 29, carbs: 41, fat: 16, extra: { sodium: 1470 } });
    expect(foodNutrition(f, 0.5, 'serving')).toMatchObject({ kcal: 210, protein: 14.5, carbs: 20.5, fat: 8 });
    expect(foodNutrition(f, 2, 'serving').kcal).toBe(840);
    expect(foodNutrition(f, 100, 'g').kcal).toBeNull();
  });

  it('is found by restaurant name and menu item, and added only once', () => {
    const byChain = searchFoods('five guys', [], 100);
    expect(byChain.length).toBeGreaterThan(20);
    expect(byChain.every((h) => h.kind === 'restaurant' && h.item.chain === 'five-guys')).toBe(true);
    const hits = searchFoods('chick-fil-a chicken sandwich', []);
    expect(hits[0]).toMatchObject({ kind: 'restaurant', item: { id: sandwich.id } });
    expect(searchFoods('large cajun fries', [])[0]).toMatchObject({ kind: 'restaurant', item: { id: 'fg-large-cajun-style-fries' } });

    const { foods, food } = adoptRestaurantFood([], sandwich.id);
    expect(adoptRestaurantFood(foods, sandwich.id).foods).toBe(foods);
    const again = searchFoods('chick-fil-a chicken sandwich', foods);
    expect(again.filter((h) => (h.kind === 'mine' ? h.food.id : h.kind === 'restaurant' ? `rest-${h.item.id}` : '') === food.id)).toEqual([{ kind: 'mine', food }]);
    // An edited copy keeps its link, so it is never added a second time.
    const edited = [{ ...food, id: 'x', name: 'My sandwich' }];
    expect(findAdoptedRestaurant(edited, sandwich.id)?.id).toBe('x');
  });

  it('diary snapshots keep their values when the food is later edited', () => {
    const f = restaurantToFood(sandwich);
    const entry = logFood(f, 1.5, 'serving', '2027-01-02', 'lunch');
    expect(entry.nutrition).toMatchObject({ kcal: 630 });
    const changed = { ...f, nutrition: { ...f.nutrition!, kcal: 1 } };
    expect(logFood(changed, 1.5, 'serving', '2027-01-02', 'lunch').nutrition.kcal).toBe(1.5);
    expect(entry.nutrition.kcal).toBe(630);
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

describe('persistence', () => {
  it('round-trips restaurant foods, favorites and snapshots in a version 5 backup', () => {
    const d: AppData = createDefaultData();
    const f = { ...restaurantToFood(sandwich), favorite: true };
    d.foods = [...d.foods, f];
    d.log = [logFood(f, 0.5, 'serving', '2027-01-02', 'dinner')];
    const parsed = parseAppData(JSON.parse(JSON.stringify(d)));
    expect(parsed.version).toBe(5);
    expect(parsed.foods[parsed.foods.length - 1]).toEqual(f);
    expect(parsed.log).toEqual(d.log);
  });

  it('keeps loading version 4 backups, and rejects restaurant data labelled with an older version', () => {
    const v4 = { ...createDefaultData(), version: 4 };
    expect(parseAppData(JSON.parse(JSON.stringify(v4))).foods).toEqual(createDefaultData().foods);
    const bad = { ...v4, foods: [...v4.foods, restaurantToFood(sandwich)] };
    expect(() => parseAppData(JSON.parse(JSON.stringify(bad)))).toThrow(/not supported|does not support/);
  });
});
