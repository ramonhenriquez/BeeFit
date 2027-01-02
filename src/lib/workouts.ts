import type { ActiveWorkout, Exercise, Measure, PlannedSet, Routine, Settings, Workout, WorkoutExercise, WorkoutSet } from '../types';
import { exerciseInfo } from '../data/exercises';
import { uid } from './id';

// ---------------------------------------------------------------------------
// Weights are stored in kg. Convert only at the input/display boundary.
// ---------------------------------------------------------------------------

export type WeightUnit = Settings['weightUnit'];
export const KG_PER_LB = 0.45359237;

/** Convert a user-entered weight to kg (kept unrounded so lb values round-trip exactly). */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB;
}

/** Display value in the user's unit, rounded to 0.1. */
export function fromKg(kg: number, unit: WeightUnit): number {
  const v = unit === 'kg' ? kg : kg / KG_PER_LB;
  return Math.round(v * 10) / 10;
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return kg === 0 ? 'bodyweight' : `${fromKg(kg, unit)} ${unit}`;
}

/** Distances are stored in km; lb users see miles. */
export const KM_PER_MI = 1.609344;
export const distanceUnit = (u: WeightUnit) => (u === 'kg' ? 'km' : 'mi');
export const toKm = (v: number, u: WeightUnit) => (u === 'kg' ? v : v * KM_PER_MI);
export const fromKm = (km: number, u: WeightUnit) => Math.round((u === 'kg' ? km : km / KM_PER_MI) * 100) / 100;

/** How an exercise is measured: the user's setting, else the library's, else the history snapshot, else weight × reps. */
export function measureOf(ex: Exercise | undefined, id?: string, snapshot?: Measure): Measure {
  return ex?.measure ?? exerciseInfo(ex?.id ?? id)?.measure ?? snapshot ?? 'weight';
}

/** "1:05" for 65 s. */
export function formatDuration(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

/** One set, as shown in history: "8 × 60 kg", "12 reps", "45 s", "30:00 · 5 km". */
export function formatSet(set: WorkoutSet, measure: Measure, unit: WeightUnit): string {
  const added = set.weight > 0 ? ` + ${fromKg(set.weight, unit)} ${unit}` : '';
  if (measure === 'cardio' || (set.seconds !== undefined && !set.reps)) {
    const parts = [set.seconds !== undefined ? (measure === 'cardio' ? formatDuration(set.seconds) : `${set.seconds} s`) : ''];
    if (set.distance !== undefined) parts.push(`${fromKm(set.distance, unit)} ${distanceUnit(unit)}`);
    return (parts.filter(Boolean).join(' · ') || '—') + (measure !== 'cardio' ? added : '');
  }
  if (measure === 'bodyweight' || set.weight === 0) return `${set.reps} reps${added}`;
  return `${set.reps} × ${fromKg(set.weight, unit)} ${unit}`;
}

/** The plan for one exercise, e.g. "3 × 8–12", "3 × 30 s", "1 × 20 min". */
export function formatTarget(sets: PlannedSet[], measure: Measure): string {
  if (!sets.length) return '';
  const s = sets[0];
  const one = measure === 'cardio' ? `${Math.round((s.seconds ?? 0) / 60)} min` : measure === 'time' ? `${s.seconds ?? 0} s`
    : s.repsMax && s.repsMax > s.reps ? `${s.reps}–${s.repsMax}` : `${s.reps}`;
  return `${sets.length} × ${one}`;
}

const sameKey = (e: WorkoutExercise, id: string | undefined, name: string) => (id && e.exerciseId ? e.exerciseId === id : e.name.trim().toLowerCase() === name.trim().toLowerCase());

/** The sets from the most recent completed session that included this exercise. */
export function lastPerformance(workouts: Workout[], exerciseId: string | undefined, name: string): { date: string; sets: WorkoutSet[] } | null {
  let best: { date: string; sets: WorkoutSet[] } | null = null;
  // Workouts are stored newest first, so on equal dates the first match is the later session.
  for (const w of workouts) {
    const sets = w.exercises.filter((e) => sameKey(e, exerciseId, name)).flatMap((e) => e.sets);
    if (sets.length && (!best || w.date > best.date)) best = { date: w.date, sets };
  }
  return best;
}

const activeSet = (s: WorkoutSet, measure: Measure) => {
  const out: WorkoutSet & { done: boolean } = { reps: measure === 'time' || measure === 'cardio' ? 0 : s.reps, weight: s.weight, done: false };
  if (s.seconds !== undefined) out.seconds = s.seconds;
  if (s.distance !== undefined) out.distance = s.distance;
  return out;
};

/** Sets for an exercise added during a session: a copy of last time's, else a sensible default. */
export function suggestedSets(measure: Measure, last: { sets: WorkoutSet[] } | null): (WorkoutSet & { done: boolean })[] {
  if (last?.sets.length) return last.sets.map((s) => activeSet(s, measure));
  if (measure === 'cardio') return [{ reps: 0, weight: 0, seconds: 20 * 60, done: false }];
  if (measure === 'time') return [1, 2, 3].map(() => ({ reps: 0, weight: 0, seconds: 30, done: false }));
  return [1, 2, 3].map(() => ({ reps: 10, weight: 0, done: false }));
}

/**
 * Start a session from a routine. Copies names and targets: later routine edits never reach it.
 * A set without a planned weight takes the weight used for that set last time (suggested, editable).
 */
export function startFromRoutine(routine: Routine, exById: Map<string, Exercise>, date: string, now = new Date(), history: Workout[] = []): ActiveWorkout {
  return {
    id: `w-${uid()}`, date, name: routine.name, routineId: routine.id, startedAt: now.toISOString(),
    exercises: routine.exercises.map((re) => {
      const ex = exById.get(re.exerciseId);
      const measure = measureOf(ex, re.exerciseId);
      const name = ex?.name ?? exerciseInfo(re.exerciseId)?.name ?? 'Deleted exercise';
      const last = lastPerformance(history, re.exerciseId, name)?.sets ?? [];
      return {
        name, exerciseId: re.exerciseId, measure, target: formatTarget(re.sets, measure),
        sets: re.sets.map((s, k) => {
          const prev = last[Math.min(k, last.length - 1)];
          const out: WorkoutSet & { done: boolean } = { reps: measure === 'time' || measure === 'cardio' ? 0 : s.reps, weight: s.weight ?? (measure === 'cardio' ? 0 : prev?.weight ?? 0), done: false };
          if (s.seconds !== undefined) out.seconds = s.seconds;
          else if (prev?.seconds !== undefined && (measure === 'time' || measure === 'cardio')) out.seconds = prev.seconds;
          if (measure === 'cardio' && prev?.distance !== undefined) out.distance = prev.distance;
          return out;
        }),
      };
    }),
  };
}

/** Move item i by `by` places (no-op at the ends). */
export function move<T>(list: T[], i: number, by: number): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const c = [...list]; [c[i], c[j]] = [c[j], c[i]]; return c;
}

export function quickWorkout(date: string, now = new Date()): ActiveWorkout {
  return { id: `w-${uid()}`, date, name: 'Quick workout', startedAt: now.toISOString(), exercises: [] };
}

/** Turn the active session into history: only completed sets are kept. null if nothing was completed. */
export function finishWorkout(active: ActiveWorkout, now = new Date()): Workout | null {
  const exercises = active.exercises
    .map((e) => ({
      name: e.name, ...(e.exerciseId ? { exerciseId: e.exerciseId } : {}), ...(e.measure ? { measure: e.measure } : {}),
      sets: e.sets.filter((s) => s.done).map(({ reps, weight, seconds, distance, notes }) => {
        const out: WorkoutSet = { reps, weight };
        if (seconds !== undefined) out.seconds = seconds;
        if (distance !== undefined) out.distance = distance;
        if (notes?.trim()) out.notes = notes.trim();
        return out;
      }),
    }))
    .filter((e) => e.sets.length > 0);
  if (!exercises.length) return null;
  const minutes = Math.round((now.getTime() - new Date(active.startedAt).getTime()) / 60000);
  const out: Workout = { id: active.id, date: active.date, name: active.name.trim() || 'Workout', exercises };
  if (active.routineId) out.routineId = active.routineId;
  if (Number.isFinite(minutes) && minutes >= 0) out.durationMin = minutes;
  if (active.notes?.trim()) out.notes = active.notes.trim();
  return out;
}

export function duplicateRoutine(r: Routine): Routine {
  return { ...structuredClone(r), id: `rt-${uid()}`, name: `${r.name} (copy)` };
}

export function completedSets(w: Workout): number {
  return w.exercises.reduce((n, e) => n + e.sets.length, 0);
}

/** Total reps × kg across a session (bodyweight sets count 0). */
export function volumeKg(w: Workout): number {
  return Math.round(w.exercises.reduce((n, e) => n + e.sets.reduce((m, s) => m + s.reps * s.weight, 0), 0));
}
