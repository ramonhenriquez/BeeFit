import type { Equipment, Exercise, Muscle } from '../types';

const e = (id: string, name: string, muscle: Muscle, equipment: Equipment): Exercise => ({ id: `x-${id}`, name, muscle, equipment });

export const SEED_EXERCISES: Exercise[] = [
  e('bench', 'Bench press', 'chest', 'barbell'),
  e('incline-db', 'Incline dumbbell press', 'chest', 'dumbbell'),
  e('pushup', 'Push-up', 'chest', 'bodyweight'),
  e('fly', 'Cable fly', 'chest', 'cable'),
  e('deadlift', 'Deadlift', 'back', 'barbell'),
  e('row', 'Barbell row', 'back', 'barbell'),
  e('pullup', 'Pull-up', 'back', 'bodyweight'),
  e('lat', 'Lat pulldown', 'back', 'cable'),
  e('db-row', 'One-arm dumbbell row', 'back', 'dumbbell'),
  e('ohp', 'Overhead press', 'shoulders', 'barbell'),
  e('lateral', 'Lateral raise', 'shoulders', 'dumbbell'),
  e('facepull', 'Face pull', 'shoulders', 'cable'),
  e('curl', 'Dumbbell curl', 'arms', 'dumbbell'),
  e('pushdown', 'Triceps pushdown', 'arms', 'cable'),
  e('dip', 'Dip', 'arms', 'bodyweight'),
  e('squat', 'Back squat', 'legs', 'barbell'),
  e('legpress', 'Leg press', 'legs', 'machine'),
  e('rdl', 'Romanian deadlift', 'legs', 'barbell'),
  e('lunge', 'Walking lunge', 'legs', 'dumbbell'),
  e('legcurl', 'Leg curl', 'legs', 'machine'),
  e('calf', 'Calf raise', 'legs', 'machine'),
  e('hipthrust', 'Hip thrust', 'glutes', 'barbell'),
  e('plank', 'Plank', 'core', 'bodyweight'),
  e('hanging', 'Hanging leg raise', 'core', 'bodyweight'),
  e('swing', 'Kettlebell swing', 'full_body', 'kettlebell'),
  e('row-erg', 'Rowing machine', 'cardio', 'machine'),
];
