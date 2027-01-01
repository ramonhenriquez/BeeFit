import { describe, expect, it } from 'vitest';
import type { Workout } from '../types';
import { bodySummary, exerciseHistory, exerciseOptions, personalBest, upsertBody } from './progress';
import { createDefaultData, parseAppData } from './storage';
import { fromKg, toKg } from './workouts';

const w = (id: string, date: string, sets: [number, number][], ex: { name: string; exerciseId?: string } = { name: 'Bench press', exerciseId: 'x-bench' }): Workout =>
  ({ id, date, name: `Session ${id}`, exercises: [{ ...ex, sets: sets.map(([reps, weight]) => ({ reps, weight })) }] });

describe('body weight', () => {
  it('adds, edits and keeps one entry per date, sorted', () => {
    let b = upsertBody([], '2026-12-10', 82);
    b = upsertBody(b, '2026-11-01', 85);
    expect(b.map((e) => e.date)).toEqual(['2026-11-01', '2026-12-10']);
    const id = b[1].id;
    b = upsertBody(b, '2026-12-10', 81.5);
    expect(b).toHaveLength(2); expect(b[1]).toEqual({ id, date: '2026-12-10', weight: 81.5 });
    b = upsertBody(b, '2026-12-12', 81.5, id); // edit moves date
    expect(b.map((e) => e.date)).toEqual(['2026-11-01', '2026-12-12']); expect(b[1].id).toBe(id);
  });
  it('summarises latest, total change and 30-day change', () => {
    const b = [{ id: 'a', date: '2026-10-01', weight: 86 }, { id: 'b', date: '2026-11-20', weight: 84 }, { id: 'c', date: '2026-12-31', weight: 82.5 }];
    expect(bodySummary(b)).toEqual({ latest: b[2], change: -3.5, change30: -1.5 });
    expect(bodySummary([b[2]])!.change30).toBeNull();
    expect(bodySummary([])).toBeNull();
  });
  it('stores kg and displays lb', () => {
    const b = upsertBody([], '2026-12-31', toKg(180, 'lb'));
    expect(fromKg(b[0].weight, 'lb')).toBe(180); expect(b[0].weight).toBeCloseTo(81.647, 3);
  });
  it('persists through a backup round trip and rejects invalid entries', () => {
    const d = { ...createDefaultData(), body: upsertBody([], '2026-12-31', 80) };
    expect(parseAppData(JSON.parse(JSON.stringify(d))).body).toEqual(d.body);
    expect(() => parseAppData({ ...d, body: [{ id: 'x', date: '2026-12-31', weight: -1 }] })).toThrow();
  });
});

describe('exercise progress', () => {
  const workouts = [
    w('3', '2026-12-20', [[5, 100], [3, 105]]),
    w('1', '2026-12-01', [[8, 90], [8, 90]]),
    w('2', '2026-12-10', [[5, 105], [5, 105]]),
    w('4', '2026-12-21', [[10, 0]], { name: 'Pull-up' }),
  ];
  it('lists exercises from history with session counts', () => {
    expect(exerciseOptions(workouts)).toEqual([
      { key: 'x-bench', name: 'Bench press', sessions: 3 },
      { key: 'name:pull-up', name: 'Pull-up', sessions: 1 },
    ]);
  });
  it('builds chronological per-session history with top set, reps and volume', () => {
    const h = exerciseHistory(workouts, 'x-bench');
    expect(h.map((s) => s.date)).toEqual(['2026-12-01', '2026-12-10', '2026-12-20']);
    expect(h[2]).toMatchObject({ topWeight: 105, topReps: 3, totalReps: 8, volume: 815 });
    expect(exerciseHistory(workouts, 'name:pull-up')[0]).toMatchObject({ topWeight: 0, topReps: 10, volume: 0 });
  });
  it('best recorded set prefers heavier, then more reps', () => {
    expect(personalBest(exerciseHistory(workouts, 'x-bench'))).toMatchObject({ date: '2026-12-10', topWeight: 105, topReps: 5 });
    expect(personalBest([])).toBeNull();
  });
  it('uses recorded snapshots, so routine/exercise changes do not alter history', () => {
    const renamed = [...workouts, w('5', '2026-12-30', [[5, 107.5]], { name: 'Barbell bench', exerciseId: 'x-bench' })];
    expect(exerciseOptions(renamed)[0]).toEqual({ key: 'x-bench', name: 'Barbell bench', sessions: 4 });
    expect(exerciseHistory(renamed, 'x-bench')[0].sets).toEqual([{ reps: 8, weight: 90 }, { reps: 8, weight: 90 }]);
    expect(workouts[0].exercises[0].sets).toEqual([{ reps: 5, weight: 100 }, { reps: 3, weight: 105 }]);
  });
});
