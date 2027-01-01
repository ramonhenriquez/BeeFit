import { describe, expect, it } from 'vitest';
import type { Food, Recipe } from '../types';
import { createDefaultData, parseAppData } from './storage';
import { dayTotals, foodNutrition, isoDate, logFood, logRecipe, recipeNutrition, resizeEntry, shiftDate } from './nutrition';

const chicken: Food = { id: 'chk', name: 'Chicken', category: 'proteins', defaultQuantity: 150, defaultUnit: 'g',
  nutrition: { per: 100, unit: 'g', kcal: 165, protein: 31, carbs: 0, fat: 3.6 } };
const rice: Food = { id: 'rice', name: 'Rice', category: 'grains', defaultQuantity: 75, defaultUnit: 'g',
  nutrition: { per: 100, unit: 'g', kcal: 360, protein: 7, carbs: 80, fat: null } };
const basil: Food = { id: 'basil', name: 'Basil', category: 'vegetables', defaultQuantity: 1, defaultUnit: 'pack' };
const foods = new Map([chicken, rice, basil].map((f) => [f.id, f]));
const bowl: Recipe = { id: 'bowl', name: 'Bowl', description: '', emoji: '🍚', servings: 2, ingredients: [
  { foodId: 'chk', quantity: 0.4, unit: 'kg' }, { foodId: 'rice', quantity: 200, unit: 'g' }, { foodId: 'basil', quantity: 1, unit: 'pack' },
] };

describe('food nutrition', () => {
  it('scales by amount with unit conversion', () => {
    expect(foodNutrition(chicken, 0.25, 'kg')).toEqual({ kcal: 412.5, protein: 77.5, carbs: 0, fat: 9, incomplete: false });
  });
  it('keeps zero as zero and unknown as null', () => {
    const n = foodNutrition(rice, 100, 'g');
    expect(n.carbs).toBe(80); expect(n.fat).toBeNull();
    expect(foodNutrition(chicken, 100, 'g').carbs).toBe(0);
  });
  it('is unknown without data or with incompatible units', () => {
    expect(foodNutrition(basil, 1, 'pack').kcal).toBeNull();
    expect(foodNutrition(chicken, 1, 'piece').kcal).toBeNull();
    expect(foodNutrition(undefined, 1, 'g').kcal).toBeNull();
  });
});

describe('recipe nutrition', () => {
  it('sums known ingredients per serving and flags missing ones', () => {
    const n = recipeNutrition(bowl, 1, foods);
    expect(n.kcal).toBe(690); // (660 + 720) / 2
    expect(n.protein).toBe(69); // (124 + 14) / 2
    expect(n.fat).toBe(7.2); // only chicken has fat
    expect(n.incomplete).toBe(true);
  });
  it('is unknown when no ingredient has data', () => {
    const r: Recipe = { ...bowl, ingredients: [{ foodId: 'basil', quantity: 1, unit: 'pack' }] };
    expect(recipeNutrition(r, 1, foods)).toEqual({ kcal: null, protein: null, carbs: null, fat: null, incomplete: false });
  });
});

describe('daily totals', () => {
  it('sums known values and counts unknown entries without treating them as zero', () => {
    const d = '2026-12-31';
    const entries = [logFood(chicken, 200, 'g', d, 'lunch'), logFood(rice, 100, 'g', d, 'lunch'), logFood(basil, 1, 'pack', d, 'dinner')];
    const t = dayTotals(entries);
    expect(t.kcal).toEqual({ total: 690, unknown: 1, partial: true });
    expect(t.fat).toEqual({ total: 7.2, unknown: 2, partial: true });
    expect(dayTotals([entries[0]]).kcal.partial).toBe(false);
    expect(dayTotals([]).kcal).toEqual({ total: 0, unknown: 0, partial: false });
  });
  it('marks totals partial when a recipe entry is incomplete', () => {
    expect(dayTotals([logRecipe(bowl, 1, foods, '2026-12-31', 'dinner')]).kcal.partial).toBe(true);
  });
});

describe('history preservation', () => {
  it('snapshots name and values, so editing or deleting the food changes nothing', () => {
    const e = logFood(chicken, 100, 'g', '2026-12-31', 'lunch');
    chicken.nutrition!.kcal = 999; chicken.name = 'Renamed';
    expect(e.name).toBe('Chicken'); expect(e.nutrition.kcal).toBe(165);
    chicken.nutrition!.kcal = 165; chicken.name = 'Chicken';
    const data = { ...createDefaultData(), log: [e] };
    const restored = parseAppData(JSON.parse(JSON.stringify(data)));
    expect(restored.log[0]).toEqual(e);
  });
  it('recipe entries survive recipe deletion through a backup round trip', () => {
    const e = logRecipe(bowl, 1.5, foods, '2026-12-31', 'dinner');
    const data = { ...createDefaultData(), log: [e] };
    expect(data.recipes.some((r) => r.id === 'bowl')).toBe(false);
    expect(parseAppData(JSON.parse(JSON.stringify(data))).log[0].nutrition.kcal).toBe(1035);
  });
  it('resizing rescales the snapshot, not current food data', () => {
    const e = logFood(chicken, 100, 'g', '2026-12-31', 'lunch');
    chicken.nutrition!.kcal = 1;
    const r = resizeEntry(e, 50);
    chicken.nutrition!.kcal = 165;
    expect(r.nutrition.kcal).toBe(82.5); expect(r.kind === 'food' && r.quantity).toBe(50); expect(r.id).toBe(e.id);
  });
});

describe('dates', () => {
  it('formats local dates and shifts across month boundaries', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
  });
});
