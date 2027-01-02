import { describe, expect, it } from 'vitest';
import type { Routine } from '../types';
import { createDefaultData, parseAppData } from './storage';
import { SEED_FOODS, SEED_RECIPES } from '../data/seed';
import { PersistenceSession } from './persistence';
import { duplicateRoutine, finishWorkout, formatWeight, fromKg, quickWorkout, startFromRoutine, toKg, volumeKg } from './workouts';

const data = createDefaultData();
const exById = new Map(data.exercises.map((x) => [x.id, x]));
const bench = data.exercises.find((x) => x.name === 'Bench press')!;
const squat = data.exercises.find((x) => x.name === 'Back squat')!;
const routine: Routine = { id: 'rt-1', name: 'Strength A', exercises: [
  { exerciseId: squat.id, sets: [{ reps: 5, weight: 100 }, { reps: 5, weight: 100 }] },
  { exerciseId: bench.id, sets: [{ reps: 8 }] },
] };
const at = (min: number) => new Date(Date.UTC(2026, 11, 31, 10, min));

describe('weight units', () => {
  it('stores kg and converts lb at the boundary', () => {
    expect(toKg(100, 'kg')).toBe(100);
    expect(toKg(225, 'lb')).toBeCloseTo(102.058, 3);
    expect(fromKg(toKg(225, 'lb'), 'lb')).toBe(225);
    expect(fromKg(100, 'lb')).toBe(220.5);
    expect(formatWeight(0, 'kg')).toBe('bodyweight');
    expect(formatWeight(60, 'lb')).toBe('132.3 lb');
  });
});

describe('library and routines', () => {
  it('seeds exercises with muscle groups and equipment, and v1 data migrates with them', () => {
    expect(data.exercises.length).toBeGreaterThan(20);
    expect(bench).toMatchObject({ muscle: 'chest', equipment: 'barbell' });
    const v1 = JSON.parse(JSON.stringify({ ...data, foods: SEED_FOODS, recipes: SEED_RECIPES }));
    for (const k of ['log', 'exercises', 'routines', 'workouts', 'activeWorkout', 'body', 'goals']) delete v1[k];
    delete v1.settings.weightUnit; delete v1.settings.currency; delete v1.settings.restSec; v1.version = 1;
    const m = parseAppData(v1);
    expect(m.exercises).toEqual(data.exercises); expect(m.routines).toEqual([]); expect(m.activeWorkout).toBeNull();
  });
  it('duplicates routines deeply with a new id', () => {
    const copy = duplicateRoutine(routine);
    expect(copy.id).not.toBe(routine.id); expect(copy.name).toBe('Strength A (copy)');
    copy.exercises[0].sets[0].reps = 1;
    expect(routine.exercises[0].sets[0].reps).toBe(5);
  });
});

describe('sessions', () => {
  it('starts from a routine with ordered exercises and planned targets', () => {
    const a = startFromRoutine(routine, exById, '2026-12-31', at(0));
    expect(a.exercises.map((e) => e.name)).toEqual(['Back squat', 'Bench press']);
    expect(a.exercises[0].sets[0]).toEqual({ reps: 5, weight: 100, done: false });
    expect(a.exercises[1].sets[0].weight).toBe(0);
    expect(a.routineId).toBe('rt-1');
  });
  it('finishing keeps only completed sets, notes and duration', () => {
    const a = startFromRoutine(routine, exById, '2026-12-31', at(0));
    a.exercises[0].sets[0] = { reps: 5, weight: 102.5, done: true, notes: ' felt easy ' };
    a.exercises[0].sets[1].done = false;
    const w = finishWorkout(a, at(47))!;
    expect(w).toEqual({ id: a.id, date: '2026-12-31', name: 'Strength A', routineId: 'rt-1', durationMin: 47,
      exercises: [{ name: 'Back squat', exerciseId: squat.id, measure: 'weight', sets: [{ reps: 5, weight: 102.5, notes: 'felt easy' }] }] });
    expect(volumeKg(w)).toBe(513);
  });
  it('returns null when nothing was completed; quick workouts start empty', () => {
    expect(finishWorkout(startFromRoutine(routine, exById, '2026-12-31'))).toBeNull();
    expect(quickWorkout('2026-12-31').exercises).toEqual([]);
  });
  it('history is independent of later routine and exercise edits or deletion', () => {
    const a = startFromRoutine(routine, exById, '2026-12-31', at(0));
    a.exercises[0].sets[0].done = true;
    const w = finishWorkout(a, at(30))!;
    routine.exercises[0].sets[0].weight = 999; routine.name = 'Renamed';
    const d = { ...createDefaultData(), routines: [], exercises: [], workouts: [w] };
    const back = parseAppData(JSON.parse(JSON.stringify(d))).workouts[0];
    expect(back.name).toBe('Strength A'); expect(back.exercises[0]).toMatchObject({ name: 'Back squat', sets: [{ reps: 5, weight: 100 }] });
    routine.exercises[0].sets[0].weight = 100; routine.name = 'Strength A';
  });
});

describe('persistence', () => {
  it('round-trips routines, an active workout and history through storage', () => {
    let stored: string | null = null;
    const s = new PersistenceSession({ load: () => stored, save: (r) => { stored = r; }, backup: () => {}, loadBackup: () => null });
    const active = startFromRoutine(routine, exById, '2026-12-31', at(0));
    s.update((d) => ({ ...d, routines: [routine], activeWorkout: active, settings: { ...d.settings, weightUnit: 'lb' } }));
    expect(s.save()).toBe(true);
    const again = new PersistenceSession({ load: () => stored, save: () => {}, backup: () => {}, loadBackup: () => null }).getSnapshot();
    expect(again.persistence.kind).toBe('saved');
    expect(again.data.routines).toEqual([routine]); expect(again.data.activeWorkout).toEqual(active);
    expect(again.data.settings.weightUnit).toBe('lb');
  });
  it('rejects malformed workout data', () => {
    const base = createDefaultData();
    for (const patch of [
      { exercises: [{ ...bench, muscle: 'neck' }] },
      { routines: [{ ...routine, exercises: [{ exerciseId: bench.id, sets: [{ reps: '8' }] }] }] },
      { activeWorkout: { ...quickWorkout('2026-12-31'), exercises: [{ name: 'X', sets: [{ reps: 1, weight: 0 }] }] } },
      { workouts: [{ id: 'w', date: '2026-12-31', name: 'W', exercises: [{ name: 'X', sets: [{ reps: 1, weight: 0, done: true }] }] }] },
      { activeWorkout: undefined },
    ]) expect(() => parseAppData({ ...base, ...patch })).toThrow();
  });
});
