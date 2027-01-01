import { describe, expect, it } from 'vitest';
import type { Food, GroceryItem } from '../types';
import { budgetLeft, itemCost, listCost } from './budget';
import { lineKey, mergeGroceryList } from './grocery';
import { createDefaultData, parseAppData } from './storage';

const rice: Food = { id: 'rice', name: 'Rice', category: 'grains', defaultQuantity: 1, defaultUnit: 'kg', price: { amount: 4, per: 1, unit: 'kg' } };
const milk: Food = { id: 'milk', name: 'Milk', category: 'dairy', defaultQuantity: 1, defaultUnit: 'l', price: { amount: 1.2, per: 1, unit: 'l' } };
const eggs: Food = { id: 'eggs', name: 'Eggs', category: 'dairy', defaultQuantity: 12, defaultUnit: 'piece', price: { amount: 0, per: 12, unit: 'piece' } };
const basil: Food = { id: 'basil', name: 'Basil', category: 'vegetables', defaultQuantity: 1, defaultUnit: 'pack' };
const foods = new Map([rice, milk, eggs, basil].map((f) => [f.id, f]));
const item = (foodId: string | undefined, quantity: number | null, unit: GroceryItem['unit'], extra: Partial<GroceryItem> = {}): GroceryItem =>
  ({ id: `${foodId}-${quantity}`, foodId, name: foodId ?? 'Paper towels', category: 'other', quantity, unit, checked: false, source: 'generated', ...extra });

describe('item cost', () => {
  it('converts the list quantity to the price unit', () => {
    expect(itemCost(item('rice', 500, 'g'), rice)).toEqual({ cost: 2, source: 'estimate' });
    expect(itemCost(item('milk', 2, 'cup'), milk).cost).toBe(0.57); // 473 ml
  });
  it('keeps a real zero price as zero', () => {
    expect(itemCost(item('eggs', 6, 'piece'), eggs)).toEqual({ cost: 0, source: 'estimate' });
  });
  it('reports missing prices, quantities and unit mismatches as unknown', () => {
    expect(itemCost(item('basil', 1, 'pack'), basil)).toEqual({ cost: null, source: 'missing', reason: 'no-price' });
    expect(itemCost(item('rice', null, null), rice).reason).toBe('no-quantity');
    expect(itemCost(item('rice', 2, 'cup'), rice).reason).toBe('unit-mismatch');
    expect(itemCost(item(undefined, 1, 'pack'), undefined).reason).toBe('no-price');
  });
  it('uses a manual override, including for unpriced items', () => {
    expect(itemCost(item('rice', 500, 'g', { price: 3.1 }), rice)).toEqual({ cost: 3.1, source: 'manual' });
    expect(itemCost(item('basil', 1, 'pack', { price: 2 }), basil).cost).toBe(2);
  });
});

describe('list cost and budget', () => {
  const list = [item('rice', 1.5, 'kg'), item('milk', 500, 'ml'), item('basil', 1, 'pack'), item(undefined, null, null, { price: 2.5, source: 'manual' })];
  it('sums known costs and counts unknown ones instead of adding 0', () => {
    expect(listCost(list, foods)).toEqual({ total: 9.1, missing: 1, partial: true });
    expect(listCost([], foods)).toEqual({ total: 0, missing: 0, partial: false });
  });
  it('compares with the budget', () => {
    const c = listCost(list, foods);
    expect(budgetLeft(c, 20)).toBe(10.9);
    expect(budgetLeft(c, 5)).toBe(-4.1);
    expect(budgetLeft(c, null)).toBeNull();
  });
});

describe('price persistence', () => {
  it('keeps manual overrides through list regeneration', () => {
    const existing = [item('rice', 1, 'kg', { price: 5 })];
    const merged = mergeGroceryList(existing, [{ key: lineKey('rice', 'kg'), foodId: 'rice', name: 'Rice', category: 'grains', quantity: 2, unit: 'kg', fromRecipes: [] }] as never, { keepManual: true });
    expect(merged[0].price).toBe(5);
    expect(mergeGroceryList([], [{ key: lineKey('rice', 'kg'), foodId: 'rice', name: 'Rice', category: 'grains', quantity: 2, unit: 'kg', fromRecipes: [] }] as never, { keepManual: true })[0].price).toBeUndefined();
  });
  it('round-trips food prices and overrides; rejects invalid ones', () => {
    const d = createDefaultData();
    d.foods[0] = { ...d.foods[0], price: { amount: 3, per: 500, unit: 'g' } };
    d.grocery = [item('x', 1, 'kg', { price: 0 })];
    expect(parseAppData(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(() => parseAppData({ ...d, grocery: [{ ...d.grocery[0], price: '1' }] })).toThrow(/price/);
    expect(() => parseAppData({ ...d, foods: [{ ...d.foods[0], price: { amount: -1, per: 1, unit: 'g' } }] })).toThrow(/price/);
  });
});
