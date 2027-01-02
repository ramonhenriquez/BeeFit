import { describe, expect, it } from 'vitest';
import type { Food, LogEntry } from '../types';
import { createDefaultData, parseAppData } from './storage';
import { customFood, defaultServing, entryPer, isOneOff, logFood, perBase, supportedUnits, withEntryNutrition } from './nutrition';

const foods = createDefaultData().foods;
const bacon = foods.find((f) => f.id === 'bacon')!;
const unknown = { kcal: null, protein: null, carbs: null, fat: null };

describe('diary logging helpers', () => {
  it('offers only units the nutrition can be calculated in', () => {
    const units = supportedUnits(bacon);
    expect(units).toEqual(expect.arrayContaining(['g', 'kg', 'oz', 'lb', 'slice']));
    expect(units).not.toContain('cup');
    expect(units).not.toContain('serving');
    const perServing: Food = { id: 'x', name: 'X', category: 'other', defaultQuantity: 1, defaultUnit: 'serving', nutrition: { per: 1, unit: 'serving', ...unknown } };
    expect(supportedUnits(perServing)).toEqual(['serving']);
  });

  it('defaults to one serving for per-serving foods, else the last usable amount, else the usual amount', () => {
    const f = customFood({ name: 'Ramen', serving: '1 bowl', values: unknown, extra: {} }, true);
    expect(defaultServing(f, { quantity: 0.5, unit: 'serving' })).toEqual({ quantity: 1, unit: 'serving' });
    expect(defaultServing(bacon, { quantity: 3, unit: 'slice' })).toEqual({ quantity: 3, unit: 'slice' });
    expect(defaultServing(bacon, { quantity: 1, unit: 'cup' })).toEqual({ quantity: 4, unit: 'slice' });
    expect(defaultServing(bacon, null)).toEqual({ quantity: 4, unit: 'slice' });
  });

  it('builds custom foods per serving, keeping unknowns unknown; one-off ids are marked', () => {
    const once = customFood({ name: ' Sushi combo ', serving: '1 combo', values: { kcal: 650, protein: null, carbs: null, fat: null }, extra: { sodium: 1200 } }, false);
    expect(once).toMatchObject({ name: 'Sushi combo (1 combo)', custom: true, defaultUnit: 'serving', nutrition: { per: 1, unit: 'serving', kcal: 650, protein: null, extra: { sodium: 1200 } } });
    expect(isOneOff(once.id)).toBe(true);
    const kept = customFood({ name: 'Bar', serving: '', values: unknown, extra: {} }, true);
    expect(kept.name).toBe('Bar');
    expect(isOneOff(kept.id)).toBe(false);
    expect(kept.nutrition).not.toHaveProperty('extra');
    const e = logFood(once, 0.8, 'serving', '2027-01-02', 'dinner');
    expect(e.nutrition).toEqual({ kcal: 520, protein: null, carbs: null, fat: null, incomplete: false, extra: { sodium: 960 } });
    // A one-off entry round-trips through storage without its food existing.
    const d = { ...createDefaultData(), log: [e] };
    expect(parseAppData(JSON.parse(JSON.stringify(d))).log).toEqual([e]);
  });

  it('edits one entry from per-serving / per-100 g values, leaving unknowns unknown', () => {
    const e = logFood(bacon, 50, 'g', '2027-01-02', 'breakfast') as LogEntry & { kind: 'food' };
    expect(perBase('g')).toBe(100); expect(perBase('slice')).toBe(1);
    const per = entryPer(e);
    expect(per.values.kcal).toBe(393);
    const next = withEntryNutrition(e, 200, { values: { ...per.values, carbs: null }, extra: { fiber: 2 } });
    expect(next).toMatchObject({ id: e.id, quantity: 200, nutrition: { kcal: 786, carbs: null, extra: { fiber: 4 } } });
    const mystery = logFood(customFood({ name: 'M', serving: '', values: unknown, extra: {} }, false), 2, 'serving', '2027-01-02', 'snack') as LogEntry & { kind: 'food' };
    expect(entryPer(mystery).values).toEqual(unknown);
    expect(withEntryNutrition(mystery, 2, { values: { ...unknown, kcal: 300 }, extra: {} }).nutrition).toEqual({ kcal: 600, protein: null, carbs: null, fat: null, incomplete: false });
  });
});
