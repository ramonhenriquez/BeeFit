import { describe, expect, it } from 'vitest';
import type { AppData, Routine, Workout } from '../types';
import { MUSCLES } from '../types';
import { DEFAULT_EXERCISES, EXERCISE_LIBRARY, exerciseInfo, SEED_EXERCISE_IDS } from '../data/exercises';
import { PROGRAMS, templateRoutine } from '../data/routineTemplates';
import { createDefaultData, parseAppData } from './storage';
import { asVersion } from '../test/legacy';
import { finishWorkout, formatSet, formatTarget, lastPerformance, measureOf, move, startFromRoutine, suggestedSets } from './workouts';
import { exerciseHistory, muscleFrequency, personalRecords, weekStart, weeklyWorkouts } from './progress';

const ORIGINAL_26 = ['Bench press', 'Incline dumbbell press', 'Push-up', 'Cable fly', 'Deadlift', 'Barbell row', 'Pull-up', 'Lat pulldown',
  'One-arm dumbbell row', 'Overhead press', 'Lateral raise', 'Face pull', 'Dumbbell curl', 'Triceps pushdown', 'Dip', 'Back squat', 'Leg press',
  'Romanian deadlift', 'Walking lunge', 'Leg curl', 'Calf raise', 'Hip thrust', 'Plank', 'Hanging leg raise', 'Kettlebell swing', 'Rowing machine'];

const w = (id: string, date: string, exercises: Workout['exercises']): Workout => ({ id, date, name: `W ${id}`, exercises });
const fmt = { weight: (kg: number) => `${kg} kg`, time: (s: number) => `${s} s`, distance: (km: number) => `${km} km` };

describe('exercise library', () => {
  it('has 100–150 unique exercises covering every muscle group, each with muscles, instructions and form guidance', () => {
    expect(EXERCISE_LIBRARY.length).toBeGreaterThanOrEqual(100);
    expect(EXERCISE_LIBRARY.length).toBeLessThanOrEqual(150);
    expect(new Set(EXERCISE_LIBRARY.map((x) => x.id)).size).toBe(EXERCISE_LIBRARY.length);
    expect(new Set(EXERCISE_LIBRARY.map((x) => x.name.toLowerCase())).size).toBe(EXERCISE_LIBRARY.length);
    for (const m of MUSCLES) expect(EXERCISE_LIBRARY.filter((x) => x.muscle === m).length, m).toBeGreaterThanOrEqual(5);
    for (const x of EXERCISE_LIBRARY) {
      expect(x.primary.length, x.id).toBeGreaterThan(0);
      expect(x.how.length, x.id).toBeGreaterThan(30);
      expect(x.form.length, x.id).toBeGreaterThan(15);
    }
    expect(EXERCISE_LIBRARY.filter((x) => x.measure === 'cardio').length).toBeGreaterThanOrEqual(8);
    expect(EXERCISE_LIBRARY.filter((x) => x.measure === 'time').length).toBeGreaterThanOrEqual(5);
  });

  it('keeps the original 26 exercise ids and names', () => {
    expect(SEED_EXERCISE_IDS).toHaveLength(26);
    expect(SEED_EXERCISE_IDS.map((id) => exerciseInfo(id)!.name)).toEqual(ORIGINAL_26);
    expect(SEED_EXERCISE_IDS[0]).toBe('x-bench');
    expect(createDefaultData().exercises).toEqual(DEFAULT_EXERCISES());
  });
});

describe('upgrading earlier data', () => {
  const earlier = (): AppData => {
    const d = createDefaultData();
    d.exercises = d.exercises.filter((x) => SEED_EXERCISE_IDS.includes(x.id) && x.id !== 'x-dip').map(({ measure: _m, ...x }) => x);
    d.exercises.push({ id: 'x-mine', name: 'Hammer Curl', muscle: 'arms', equipment: 'dumbbell', custom: true });
    d.routines = [{ id: 'rt-1', name: 'Mine', exercises: [{ exerciseId: 'x-bench', sets: [{ reps: 5, weight: 100 }] }] }];
    d.workouts = [w('a', '2026-12-01', [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 5, weight: 100 }] }])];
    return d;
  };

  it('adds the new library exercises to version 5 data without restoring deleted ones or duplicating custom ones', () => {
    const before = earlier();
    const m = parseAppData(asVersion(before, 5));
    expect(m.version).toBe(6);
    expect(m.exercises.slice(0, before.exercises.length)).toEqual(before.exercises);
    expect(m.exercises.some((x) => x.id === 'x-dip')).toBe(false);
    expect(m.exercises.filter((x) => x.name.toLowerCase() === 'hammer curl')).toHaveLength(1);
    expect(m.exercises.length).toBe(before.exercises.length + EXERCISE_LIBRARY.length - 26 - 1);
    expect(m.routines).toEqual(before.routines);
    expect(m.workouts).toEqual(before.workouts);
    expect(m.settings.restSec).toBe(90);
    // Exercises stored without a measure use the library's.
    expect(measureOf(m.exercises.find((x) => x.id === 'x-plank'))).toBe('time');
    expect(measureOf(m.exercises.find((x) => x.id === 'x-mine'))).toBe('weight');
  });

  it('round-trips version 6 fields, and rejects them in data labelled with an earlier version', () => {
    const d = createDefaultData();
    d.routines = [{ id: 'rt', name: 'R', exercises: [{ exerciseId: 'x-plank', sets: [{ reps: 0, seconds: 45 }] }, { exerciseId: 'x-bench', sets: [{ reps: 8, repsMax: 12 }] }] }];
    d.workouts = [w('c', '2027-01-01', [{ name: 'Treadmill', exerciseId: 'x-treadmill', measure: 'cardio', sets: [{ reps: 0, weight: 0, seconds: 1800, distance: 5 }] }])];
    d.activeWorkout = { ...startFromRoutine(d.routines[0], new Map(d.exercises.map((x) => [x.id, x])), '2027-01-02'), startedAt: '2027-01-02T10:00:00.000Z' };
    d.settings.restSec = 120;
    const back = parseAppData(JSON.parse(JSON.stringify(d)));
    expect(back.routines).toEqual(d.routines);
    expect(back.workouts).toEqual(d.workouts);
    expect(back.activeWorkout).toEqual(d.activeWorkout);
    expect(back.settings.restSec).toBe(120);
    expect(() => parseAppData({ ...JSON.parse(JSON.stringify(d)), version: 5 })).toThrow(/not supported/);
  });
});

describe('templates', () => {
  it('ship the seven programs with the expected number of days, and only library exercises', () => {
    expect(PROGRAMS.map((p) => [p.name, p.days.length])).toEqual([
      ['Upper/Lower', 4], ['Push/Pull/Legs', 6], ['Full Body', 3], ['Beginner strength', 2], ['Dumbbell only', 2], ['Short ab workouts', 2], ['Rest-day core', 2],
    ]);
    const ids = new Set(EXERCISE_LIBRARY.map((x) => x.id));
    for (const p of PROGRAMS) for (const d of p.days) {
      expect(d.exercises.length, d.name).toBeGreaterThanOrEqual(3);
      for (const e of d.exercises) {
        expect(ids.has(e.exerciseId), `${d.name} ${e.exerciseId}`).toBe(true);
        expect(e.sets.length).toBeGreaterThan(0);
      }
    }
    const db = PROGRAMS.find((p) => p.id === 'dumbbell')!;
    for (const d of db.days) for (const e of d.exercises) expect(['dumbbell', 'bodyweight']).toContain(exerciseInfo(e.exerciseId)!.equipment);
  });

  it('become editable routines that are independent copies', () => {
    const p = PROGRAMS[0]; const d = p.days[0];
    const r = templateRoutine(p, d, 'rt-x');
    expect(r).toMatchObject({ id: 'rt-x', name: 'Upper A', notes: 'From the Upper/Lower template (4 days a week).' });
    r.exercises[0].sets[0].reps = 99;
    expect(d.exercises[0].sets[0].reps).toBe(6);
    expect(formatTarget(d.exercises[0].sets, 'weight')).toBe('4 × 6–8');
    expect(formatTarget(PROGRAMS[0].days[1].exercises[5].sets, 'time')).toBe('3 × 45 s');
    expect(formatTarget(PROGRAMS[6].days[0].exercises[4].sets, 'cardio')).toBe('1 × 20 min');
  });
});

describe('logging', () => {
  const data = createDefaultData();
  const exById = new Map(data.exercises.map((x) => [x.id, x]));
  const routine: Routine = { id: 'rt', name: 'Day', exercises: [
    { exerciseId: 'x-bench', sets: [{ reps: 8, repsMax: 12 }, { reps: 8, repsMax: 12 }, { reps: 8, repsMax: 12 }] },
    { exerciseId: 'x-plank', sets: [{ reps: 0, seconds: 45 }] },
    { exerciseId: 'x-treadmill', sets: [{ reps: 0, seconds: 1200 }] },
  ] };
  const history = [
    w('new', '2027-01-01', [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 10, weight: 60 }, { reps: 8, weight: 62.5 }] },
      { name: 'Treadmill', exerciseId: 'x-treadmill', sets: [{ reps: 0, weight: 0, seconds: 1500, distance: 4 }] }]),
    w('old', '2026-12-20', [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 5, weight: 50 }] }]),
  ];

  it('shows last time and suggests its weights, per set, when the plan has none', () => {
    expect(lastPerformance(history, 'x-bench', 'Bench press')).toEqual({ date: '2027-01-01', sets: history[0].exercises[0].sets });
    const a = startFromRoutine(routine, exById, '2027-01-02', new Date(), history);
    expect(a.exercises[0]).toMatchObject({ measure: 'weight', target: '3 × 8–12' });
    expect(a.exercises[0].sets.map((s) => [s.reps, s.weight])).toEqual([[8, 60], [8, 62.5], [8, 62.5]]);
    expect(a.exercises[1]).toMatchObject({ measure: 'time', target: '1 × 45 s', sets: [{ reps: 0, weight: 0, seconds: 45, done: false }] });
    expect(a.exercises[2]).toMatchObject({ measure: 'cardio', sets: [{ reps: 0, seconds: 1200, distance: 4, done: false }] });
    // Without history nothing is guessed.
    expect(startFromRoutine(routine, exById, '2027-01-02').exercises[0].sets[0].weight).toBe(0);
  });

  it('adds exercises mid-workout with last time\'s sets, or defaults by measure', () => {
    expect(suggestedSets('weight', lastPerformance(history, 'x-bench', 'Bench press')).map((s) => s.weight)).toEqual([60, 62.5]);
    expect(suggestedSets('time', null)).toEqual([1, 2, 3].map(() => ({ reps: 0, weight: 0, seconds: 30, done: false })));
    expect(suggestedSets('cardio', null)).toEqual([{ reps: 0, weight: 0, seconds: 1200, done: false }]);
    expect(move(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });

  it('keeps timed and cardio values when finishing, and formats each kind of set', () => {
    const a = startFromRoutine(routine, exById, '2027-01-02', new Date(Date.UTC(2027, 0, 2, 10)), history);
    a.exercises[1].sets[0].done = true;
    a.exercises[2].sets[0].done = true;
    const done = finishWorkout(a, new Date(Date.UTC(2027, 0, 2, 10, 40)))!;
    expect(done.exercises).toEqual([
      { name: 'Plank', exerciseId: 'x-plank', measure: 'time', sets: [{ reps: 0, weight: 0, seconds: 45 }] },
      { name: 'Treadmill', exerciseId: 'x-treadmill', measure: 'cardio', sets: [{ reps: 0, weight: 0, seconds: 1200, distance: 4 }] },
    ]);
    expect(formatSet({ reps: 8, weight: 60 }, 'weight', 'kg')).toBe('8 × 60 kg');
    expect(formatSet({ reps: 12, weight: 0 }, 'bodyweight', 'kg')).toBe('12 reps');
    expect(formatSet({ reps: 8, weight: 10 }, 'bodyweight', 'kg')).toBe('8 reps + 10 kg');
    expect(formatSet({ reps: 0, weight: 0, seconds: 45 }, 'time', 'kg')).toBe('45 s');
    expect(formatSet({ reps: 0, weight: 0, seconds: 1800, distance: 5 }, 'cardio', 'kg')).toBe('30:00 · 5 km');
    expect(formatSet({ reps: 0, weight: 0, seconds: 1800, distance: 1.609344 }, 'cardio', 'lb')).toBe('30:00 · 1 mi');
    // Sets logged before version 6 (reps only) still read as reps.
    expect(formatSet({ reps: 30, weight: 0 }, 'time', 'kg')).toBe('30 reps');
  });
});

describe('progress', () => {
  const list = [
    w('1', '2027-01-01', [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 5, weight: 100 }, { reps: 12, weight: 60 }] },
      { name: 'Pull-up', exerciseId: 'x-pullup', sets: [{ reps: 10, weight: 0 }, { reps: 6, weight: 10 }] },
      { name: 'Plank', exerciseId: 'x-plank', sets: [{ reps: 0, weight: 0, seconds: 60 }] }]),
    w('2', '2026-12-28', [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 6, weight: 100 }] },
      { name: 'Treadmill', exerciseId: 'x-treadmill', sets: [{ reps: 0, weight: 0, seconds: 1800, distance: 5 }] }]),
    w('3', '2026-11-01', [{ name: 'Back squat', exerciseId: 'x-squat', sets: [{ reps: 5, weight: 120 }] }]),
  ];

  it('finds personal records by measure', () => {
    expect(personalRecords(exerciseHistory(list, 'x-bench'), 'weight', fmt).map((r) => `${r.label}: ${r.text} (${r.date})`)).toEqual([
      'Heaviest set: 100 kg × 6 (2026-12-28)', 'Most reps in a set: 12 × 60 kg (2027-01-01)', 'Best session volume: 1220 kg (2027-01-01)',
    ]);
    expect(personalRecords(exerciseHistory(list, 'x-pullup'), 'bodyweight', fmt).map((r) => r.text)).toEqual(['10 reps', '10 kg × 6', '16 reps']);
    expect(personalRecords(exerciseHistory(list, 'x-plank'), 'time', fmt).map((r) => r.text)).toEqual(['60 s']);
    expect(personalRecords(exerciseHistory(list, 'x-treadmill'), 'cardio', fmt).map((r) => r.text)).toEqual(['5 km', '1800 s']);
  });

  it('counts workouts per week and muscle groups trained', () => {
    expect(weekStart('2027-01-03')).toBe('2026-12-28'); // Sunday belongs to the week starting Monday
    const weeks = weeklyWorkouts(list, '2027-01-03', 4);
    expect(weeks).toEqual([{ week: '2026-12-07', count: 0 }, { week: '2026-12-14', count: 0 }, { week: '2026-12-21', count: 0 }, { week: '2026-12-28', count: 2 }]);
    const muscleOf = (e: Workout['exercises'][number]) => exerciseInfo(e.exerciseId)?.muscle;
    expect(muscleFrequency(list, muscleOf, '2027-01-03', 30)).toEqual([
      { muscle: 'chest', sessions: 2, sets: 3, last: '2027-01-01' },
      { muscle: 'back', sessions: 1, sets: 2, last: '2027-01-01' },
      { muscle: 'cardio', sessions: 1, sets: 1, last: '2026-12-28' },
      { muscle: 'core', sessions: 1, sets: 1, last: '2027-01-01' },
    ]);
  });
});
