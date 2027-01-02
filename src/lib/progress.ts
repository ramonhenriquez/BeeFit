import type { BodyEntry, Measure, Muscle, Workout, WorkoutExercise, WorkoutSet } from '../types';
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
  sets: WorkoutSet[];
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
    const sets = w.exercises.filter((e) => exerciseKey(e) === key).flatMap((e) => e.sets.map(({ notes: _n, ...s }) => s));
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

export interface ExerciseRecord { label: string; value: number; date: string; text: string }

/**
 * Personal records for one exercise, by how it is measured. Values are in stored units (kg, s, km);
 * `format` turns them into display text.
 */
export function personalRecords(history: ExerciseSession[], measure: Measure, format: { weight: (kg: number) => string; time: (s: number) => string; distance: (km: number) => string }): ExerciseRecord[] {
  const best = (label: string, pick: (s: WorkoutSet) => number, text: (v: number, s: WorkoutSet) => string): ExerciseRecord | null => {
    let r: ExerciseRecord | null = null;
    for (const h of history) for (const s of h.sets) {
      const v = pick(s);
      if (v > 0 && (!r || v > r.value)) r = { label, value: v, date: h.date, text: text(v, s) };
    }
    return r;
  };
  const sessionBest = (label: string, pick: (h: ExerciseSession) => number, text: (v: number) => string): ExerciseRecord | null => {
    let r: ExerciseRecord | null = null;
    for (const h of history) { const v = pick(h); if (v > 0 && (!r || v > r.value)) r = { label, value: v, date: h.date, text: text(v) }; }
    return r;
  };
  const list = measure === 'cardio'
    ? [best('Longest distance', (s) => s.distance ?? 0, (v) => format.distance(v)), best('Longest session', (s) => s.seconds ?? 0, (v) => format.time(v))]
    : measure === 'time'
      ? [best('Longest hold', (s) => s.seconds ?? 0, (v, s) => `${format.time(v)}${s.weight ? ` with ${format.weight(s.weight)}` : ''}`), best('Heaviest', (s) => s.weight, (v) => format.weight(v))]
      : measure === 'bodyweight'
        ? [best('Most reps in a set', (s) => s.reps, (v) => `${v} reps`), best('Most added weight', (s) => s.weight, (v, s) => `${format.weight(v)} × ${s.reps}`), sessionBest('Most reps in a session', (h) => h.totalReps, (v) => `${v} reps`)]
        : [(() => { const b = personalBest(history); return b && b.topWeight > 0 ? { label: 'Heaviest set', value: b.topWeight, date: b.date, text: `${format.weight(b.topWeight)} × ${b.topReps}` } : null; })(),
          best('Most reps in a set', (s) => s.reps, (v, s) => `${v} × ${format.weight(s.weight)}`),
          sessionBest('Best session volume', (h) => h.volume, (v) => format.weight(v))];
  return list.filter((r): r is ExerciseRecord => !!r);
}

/** Monday of the week containing an ISO date. */
export function weekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  return shiftDate(date, -((d.getUTCDay() + 6) % 7));
}

/** Completed workouts per week for the last `weeks` weeks, oldest first (the current week last). */
export function weeklyWorkouts(workouts: Workout[], today: string, weeks = 8): { week: string; count: number }[] {
  const current = weekStart(today);
  const out = Array.from({ length: weeks }, (_, i) => ({ week: shiftDate(current, -7 * (weeks - 1 - i)), count: 0 }));
  for (const w of workouts) { const slot = out.find((o) => o.week === weekStart(w.date)); if (slot) slot.count++; }
  return out;
}

export interface MuscleFrequency { muscle: Muscle; sessions: number; sets: number; last: string }

/** For each muscle group trained in the last `days` days (today included): sessions, sets and the last date. */
export function muscleFrequency(workouts: Workout[], muscleOf: (e: WorkoutExercise) => Muscle | undefined, today: string, days = 30): MuscleFrequency[] {
  const from = shiftDate(today, -(days - 1));
  const map = new Map<Muscle, MuscleFrequency & { dates: Set<string> }>();
  for (const w of workouts) {
    if (w.date < from || w.date > today) continue;
    for (const e of w.exercises) {
      const m = muscleOf(e); if (!m) continue;
      const r = map.get(m) ?? { muscle: m, sessions: 0, sets: 0, last: w.date, dates: new Set<string>() };
      r.sets += e.sets.length;
      r.dates.add(w.id);
      if (w.date > r.last) r.last = w.date;
      map.set(m, r);
    }
  }
  return [...map.values()].map(({ dates, ...r }) => ({ ...r, sessions: dates.size })).sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle));
}
