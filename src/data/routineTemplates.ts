import type { PlannedSet, Routine } from '../types';

// ---------------------------------------------------------------------------
// Ready-made programs. Starting one copies it into a session; "Add to my
// routines" copies it into the user's routines, where it can be edited.
// Templates themselves are never stored or changed.
// ---------------------------------------------------------------------------

export interface TemplateDay { id: string; name: string; exercises: Routine['exercises'] }
export interface Program { id: string; name: string; schedule: string; about: string; days: TemplateDay[] }

/** [exercise id without "x-", sets, reps (or seconds for holds, minutes for cardio), top of the rep range] */
type Item = [id: string, sets: number, reps: number, repsMax?: number];
const TIMED = new Set(['plank', 'side-plank', 'hollow', 'wall-sit', 'flutter', 'mountain-climber', 'farmer', 'jump-rope']);
const CARDIO = new Set(['walk', 'bike', 'treadmill', 'row-erg', 'elliptical']);

function day(program: string, id: string, name: string, items: Item[]): TemplateDay {
  return {
    id: `tpl-${program}-${id}`, name,
    exercises: items.map(([x, sets, reps, repsMax]) => {
      const one: PlannedSet = CARDIO.has(x) ? { reps: 0, seconds: reps * 60 } : TIMED.has(x) ? { reps: 0, seconds: reps } : repsMax ? { reps, repsMax } : { reps };
      return { exerciseId: `x-${x}`, sets: Array.from({ length: sets }, () => ({ ...one })) };
    }),
  };
}

export const PROGRAMS: Program[] = [
  {
    id: 'upper-lower', name: 'Upper/Lower', schedule: '4 days a week',
    about: 'Upper, Lower, rest, Upper, Lower. Each muscle is trained twice a week.',
    days: [
      day('ul', 'upper-a', 'Upper A', [['bench', 4, 6, 8], ['row', 4, 6, 8], ['db-ohp', 3, 8, 10], ['lat', 3, 8, 12], ['curl', 3, 10, 12], ['pushdown', 3, 10, 12]]),
      day('ul', 'lower-a', 'Lower A', [['squat', 4, 5, 8], ['rdl', 3, 8, 10], ['legpress', 3, 10, 12], ['legcurl', 3, 10, 12], ['calf', 4, 10, 15], ['plank', 3, 45]]),
      day('ul', 'upper-b', 'Upper B', [['incline-db', 3, 8, 10], ['pullup', 3, 6, 10], ['seated-row', 3, 10, 12], ['lateral', 3, 12, 15], ['hammer', 3, 10, 12], ['oh-ext', 3, 10, 12]]),
      day('ul', 'lower-b', 'Lower B', [['deadlift', 3, 4, 6], ['bulgarian', 3, 8, 10], ['legext', 3, 12, 15], ['hipthrust', 3, 8, 12], ['seated-calf', 3, 12, 15], ['hanging', 3, 10, 15]]),
    ],
  },
  {
    id: 'ppl', name: 'Push/Pull/Legs', schedule: '6 days a week',
    about: 'Push, Pull, Legs, then the B days, then a rest day. For lifters with some experience.',
    days: [
      day('ppl', 'push-a', 'Push A', [['bench', 4, 5, 8], ['ohp', 3, 6, 10], ['incline-db', 3, 8, 12], ['lateral', 3, 12, 15], ['pushdown', 3, 10, 12], ['oh-ext', 2, 10, 15]]),
      day('ppl', 'pull-a', 'Pull A', [['deadlift', 3, 4, 6], ['pullup', 3, 6, 10], ['row', 3, 8, 10], ['facepull', 3, 12, 15], ['bb-curl', 3, 8, 12], ['hammer', 2, 10, 12]]),
      day('ppl', 'legs-a', 'Legs A', [['squat', 4, 5, 8], ['rdl', 3, 8, 10], ['legpress', 3, 10, 12], ['legcurl', 3, 10, 12], ['calf', 4, 10, 15]]),
      day('ppl', 'push-b', 'Push B', [['ohp', 4, 5, 8], ['incline-bench', 3, 6, 10], ['chest-press', 3, 10, 12], ['fly', 3, 12, 15], ['lateral', 3, 12, 15], ['skullcrusher', 3, 8, 12]]),
      day('ppl', 'pull-b', 'Pull B', [['lat', 4, 8, 12], ['chest-row', 3, 8, 12], ['seated-row', 3, 10, 12], ['reverse-pec', 3, 12, 15], ['incline-curl', 3, 10, 12], ['cable-curl', 2, 12, 15]]),
      day('ppl', 'legs-b', 'Legs B', [['front-squat', 3, 6, 8], ['hipthrust', 3, 8, 12], ['bulgarian', 3, 8, 10], ['legext', 3, 12, 15], ['seated-calf', 3, 12, 15], ['cable-crunch', 3, 12, 15]]),
    ],
  },
  {
    id: 'full-body', name: 'Full Body', schedule: '3 days a week',
    about: 'A, B and C on non-consecutive days, e.g. Monday, Wednesday, Friday.',
    days: [
      day('fb', 'a', 'Full Body A', [['squat', 3, 5, 8], ['bench', 3, 5, 8], ['row', 3, 8, 10], ['lateral', 2, 12, 15], ['plank', 3, 45]]),
      day('fb', 'b', 'Full Body B', [['deadlift', 3, 4, 6], ['ohp', 3, 6, 8], ['lat', 3, 8, 12], ['lunge', 2, 10, 12], ['hanging', 3, 10, 12]]),
      day('fb', 'c', 'Full Body C', [['legpress', 3, 10, 12], ['incline-db', 3, 8, 12], ['seated-row', 3, 10, 12], ['rdl', 3, 8, 10], ['curl', 2, 10, 12], ['pushdown', 2, 10, 12]]),
    ],
  },
  {
    id: 'beginner', name: 'Beginner strength', schedule: '3 days a week',
    about: 'Alternate A and B (A, B, A one week; B, A, B the next). Add a little weight when every set reaches the target reps.',
    days: [
      day('beg', 'a', 'Beginner A', [['squat', 3, 5], ['bench', 3, 5], ['row', 3, 5], ['plank', 2, 30]]),
      day('beg', 'b', 'Beginner B', [['squat', 3, 5], ['ohp', 3, 5], ['deadlift', 1, 5], ['lat', 3, 8, 10]]),
    ],
  },
  {
    id: 'dumbbell', name: 'Dumbbell only', schedule: '3 days a week',
    about: 'Alternate A and B. Needs a pair of dumbbells and a bench.',
    days: [
      day('db', 'a', 'Dumbbell A', [['goblet', 3, 10, 12], ['db-bench', 3, 8, 12], ['db-row', 3, 10, 12], ['db-ohp', 3, 8, 12], ['db-rdl', 3, 10, 12], ['dead-bug', 2, 10, 12]]),
      day('db', 'b', 'Dumbbell B', [['bulgarian', 3, 8, 10], ['incline-db', 3, 8, 12], ['chest-row', 3, 10, 12], ['lateral', 3, 12, 15], ['hammer', 2, 10, 12], ['oh-ext', 2, 10, 12]]),
    ],
  },
  {
    id: 'abs', name: 'Short ab workouts', schedule: 'About 10 minutes',
    about: 'Add after a workout or do on their own. Rest 30–45 s between sets.',
    days: [
      day('abs', 'a', 'Abs A (10 min)', [['crunch', 3, 15, 20], ['reverse-crunch', 3, 12, 15], ['bicycle', 3, 20], ['plank', 2, 45]]),
      day('abs', 'b', 'Abs B (10 min)', [['dead-bug', 3, 10, 12], ['leg-raise', 3, 12, 15], ['russian-twist', 3, 20], ['side-plank', 2, 30]]),
    ],
  },
  {
    id: 'rest-core', name: 'Rest-day core', schedule: 'Optional, 10–15 minutes',
    about: 'Low-effort core work for rest days. Keep it easy: you should finish feeling fresh.',
    days: [
      day('rc', 'easy', 'Rest-day core: easy', [['bird-dog', 2, 10, 12], ['dead-bug', 2, 10], ['glute-bridge', 2, 15], ['side-plank', 2, 20], ['walk', 1, 20]]),
      day('rc', 'stability', 'Rest-day core: stability', [['pallof', 3, 10, 12], ['hollow', 3, 20], ['superman', 2, 12], ['side-plank', 2, 30]]),
    ],
  },
];

export const TEMPLATE_DAYS = PROGRAMS.flatMap((p) => p.days.map((d) => ({ program: p, day: d })));

/** A template day as a routine the user owns (new id, deep copy). */
export function templateRoutine(program: Program, d: TemplateDay, id: string): Routine {
  return { id, name: d.name, notes: `From the ${program.name} template (${program.schedule}).`, exercises: structuredClone(d.exercises) };
}
