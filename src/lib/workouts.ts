import type { ActiveWorkout, Exercise, Routine, Settings, Workout } from '../types';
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

/** Start a session from a routine. Copies names and targets: later routine edits never reach it. */
export function startFromRoutine(routine: Routine, exById: Map<string, Exercise>, date: string, now = new Date()): ActiveWorkout {
  return {
    id: `w-${uid()}`, date, name: routine.name, routineId: routine.id, startedAt: now.toISOString(),
    exercises: routine.exercises.map((re) => ({
      name: exById.get(re.exerciseId)?.name ?? 'Deleted exercise',
      exerciseId: re.exerciseId,
      sets: re.sets.map((s) => ({ reps: s.reps, weight: s.weight ?? 0, done: false })),
    })),
  };
}

export function quickWorkout(date: string, now = new Date()): ActiveWorkout {
  return { id: `w-${uid()}`, date, name: 'Quick workout', startedAt: now.toISOString(), exercises: [] };
}

/** Turn the active session into history: only completed sets are kept. null if nothing was completed. */
export function finishWorkout(active: ActiveWorkout, now = new Date()): Workout | null {
  const exercises = active.exercises
    .map((e) => ({
      name: e.name, ...(e.exerciseId ? { exerciseId: e.exerciseId } : {}),
      sets: e.sets.filter((s) => s.done).map(({ reps, weight, notes }) => (notes?.trim() ? { reps, weight, notes: notes.trim() } : { reps, weight })),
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
