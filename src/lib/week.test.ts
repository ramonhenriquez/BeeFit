import { describe, expect, it } from 'vitest';
import { copyDay } from './week';
import { lastServing } from './catalog';
import { emptyWeek } from './storage';
import type { LogEntry } from '../types';

describe('copyDay', () => {
  it('appends copies with servings and slots, keeping existing meals and the source day', () => {
    const w = emptyWeek();
    w.mon.breakfast = [{ id: 'a', recipeId: 'r1', servings: 2 }];
    w.mon.dinner = [{ id: 'b', recipeId: 'r2', servings: 3 }];
    w.wed.dinner = [{ id: 'c', recipeId: 'r9', servings: 1 }];
    const out = copyDay(w, 'mon', ['wed', 'fri', 'mon']);
    expect(out.mon).toEqual(w.mon);
    expect(out.wed.dinner.map((m) => [m.recipeId, m.servings])).toEqual([['r9', 1], ['r2', 3]]);
    expect(out.fri.breakfast).toMatchObject([{ recipeId: 'r1', servings: 2 }]);
    expect(out.fri.breakfast[0].id).not.toBe('a');
    expect(out.tue).toEqual(w.tue);
    expect(w.wed.dinner).toHaveLength(1);
  });
});

describe('lastServing', () => {
  const entry = (id: string, date: string, foodId: string, quantity: number, unit: 'g' | 'piece'): LogEntry =>
    ({ id, date, kind: 'food', foodId, name: foodId, quantity, unit, slot: 'lunch', nutrition: null } as unknown as LogEntry);
  it('returns the latest-dated serving, later entries winning ties', () => {
    const log = [entry('1', '2026-12-30', 'egg', 2, 'piece'), entry('2', '2026-12-31', 'egg', 150, 'g'), entry('3', '2026-12-31', 'egg', 3, 'piece'), entry('4', '2026-12-01', 'egg', 9, 'piece')];
    expect(lastServing(log, 'egg')).toEqual({ quantity: 3, unit: 'piece' });
    expect(lastServing(log, 'rice')).toBeNull();
  });
});
