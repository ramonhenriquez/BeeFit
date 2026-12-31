import type { BodyEntry, Workout, WorkoutExercise } from '../types';
import { uid } from './id';
import { shiftDate } from './nutrition';

// ---------------------------------------------------------------------------
// Progress maths. Reads completed history only; never mutates it. Weights in kg.
// ---------------------------------------------------------------------------

export const sortBody = (entries: BodyEntry[]) => [...entries].sort((a, b) => a.date.localeCompare(b.date));

/** Add or edit a measurement. One entry per date: saving onto a date that has one replaces it. */
export function upsertBody(entries: BodyEntry[], date: string, kg: number, id?: string): BodyEntry[] {
  const keep = entries.filter((e) => e.id !== id && e.date !== date);
  const existing = entries.find((e) => e.id === id) ?? entries.find((e) => e.date === date);
  return sortBody([...keep, { id: existing?.id ?? `b-${uid()}`, date, weight: kg }]);
}

export interface BodySummary { latest: BodyEntry; change: number; change30: number | null }

/** Latest value, change since first entry, and change vs the last entry at least 30 days earlier. */
export function bodySummary(entries: BodyEntry[]): BodySummary | null {
  const s = sortBody(entries);
  if (!s.length) return null;
  const latest = s[s.length - 1];
  const cutoff = shiftDate(latest.date, -30);
  const before = [...s].reverse().find((e) => e.date <= cutoff);
  const r = (n: number) => Math.round(n * 100) / 100;
  return { latest, change: r(latest.weight - s[0].weight), change30: before ? r(latest.weight - before.weight) : null };
}

/** Stable identity for an exercise in history: library id when known, else its recorded name. */
export const exerciseKey = (e: WorkoutExercise) => e.exerciseId ?? `name:${e.name.trim().toLowerCase()}`;

export interface ExerciseOption { key: string; name: string; sessions: number }

export function exerciseOptions(workouts: Workout[]): ExerciseOption[] {
  const map = new Map<string, ExerciseOption & { date: string }>();
  for (const w of workouts) {
    for (const e of w.exercises) {
      const k = exerciseKey(e); const o = map.get(k);
      if (!o) map.set(k, { key: k, name: e.name, sessions: 1, date: w.date });
      else { o.sessions++; if (w.date >= o.date) { o.name = e.name; o.date = w.date; } }
    }
  }
  return [...map.values()].map(({ key, name, sessions }) => ({ key, name, sessions })).sort((a, b) => a.name.localeCompare(b.name));
}

export interface ExerciseSession {
  workoutId: string;
  date: string;
  workoutName: string;
  sets: { reps: number; weight: number }[];
  /** Heaviest weight lifted (kg) and the most reps done at it. */
  topWeight: number;
  topReps: number;
  totalReps: number;
  volume: number;
}

/** Sessions containing the exercise, oldest first. Repeats within one workout are merged. */
export function exerciseHistory(workouts: Workout[], key: string): ExerciseSession[] {
  const out: ExerciseSession[] = [];
  for (const w of workouts) {
    const sets = w.exercises.filter((e) => exerciseKey(e) === key).flatMap((e) => e.sets.map(({ reps, weight }) => ({ reps, weight })));
    if (!sets.length) continue;
    const topWeight = Math.max(...sets.map((s) => s.weight));
    out.push({
      workoutId: w.id, date: w.date, workoutName: w.name, sets, topWeight,
      topReps: Math.max(...sets.filter((s) => s.weight === topWeight).map((s) => s.reps)),
      totalReps: sets.reduce((n, s) => n + s.reps, 0),
      volume: Math.round(sets.reduce((n, s) => n + s.reps * s.weight, 0) * 10) / 10,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.workoutId.localeCompare(b.workoutId));
}

/** Best recorded set: heaviest weight, ties broken by more reps, then the earliest date. */
export function personalBest(history: ExerciseSession[]): ExerciseSession | null {
  let best: ExerciseSession | null = null;
  for (const s of history) {
    if (!best || s.topWeight > best.topWeight || (s.topWeight === best.topWeight && s.topReps > best.topReps)) best = s;
  }
  return best;
}
