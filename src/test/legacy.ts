import type { AppData } from '../types';

/**
 * Test helper: current data as an earlier data version (2–5) would have stored it, without the fields data
 * version 6 added (rest timer setting, exercise measure, timed/cardio set values, rep ranges, session targets).
 */
export function asVersion(d: AppData, version: 2 | 3 | 4 | 5): Record<string, unknown> {
  const x = JSON.parse(JSON.stringify(d));
  x.version = version;
  delete x.settings.restSec;
  for (const e of x.exercises) delete e.measure;
  for (const r of x.routines) for (const e of r.exercises) for (const s of e.sets) { delete s.repsMax; delete s.seconds; }
  for (const w of [...x.workouts, ...(x.activeWorkout ? [x.activeWorkout] : [])]) {
    for (const e of w.exercises) { delete e.measure; delete e.target; for (const s of e.sets) { delete s.seconds; delete s.distance; } }
  }
  return x;
}
