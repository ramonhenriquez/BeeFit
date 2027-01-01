// ---------------------------------------------------------------------------
// Data models. Everything the app stores lives in AppData, which is a plain
// JSON-serialisable object. That keeps export/import trivial and makes a
// future cloud-sync layer a matter of swapping the storage adapter.
// ---------------------------------------------------------------------------

export const CATEGORIES = [
  'proteins',
  'vegetables',
  'fruits',
  'grains',
  'dairy',
  'legumes',
  'pantry',
  'frozen',
  'snacks',
  'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  proteins: 'Proteins',
  vegetables: 'Vegetables',
  fruits: 'Fruits',
  grains: 'Grains, rice, pasta & bread',
  dairy: 'Dairy & eggs',
  legumes: 'Legumes',
  pantry: 'Oils, spices & condiments',
  frozen: 'Frozen',
  snacks: 'Snacks & misc',
  other: 'Other',
};

export const UNITS = [
  'g', 'kg', 'oz', 'lb',
  'ml', 'l', 'tsp', 'tbsp', 'cup', 'fl_oz',
  'piece', 'slice', 'clove', 'can', 'pack', 'pinch',
] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABELS: Record<Unit, string> = {
  g: 'g', kg: 'kg', oz: 'oz', lb: 'lb',
  ml: 'ml', l: 'L', tsp: 'tsp', tbsp: 'tbsp', cup: 'cup', fl_oz: 'fl oz',
  piece: 'pc', slice: 'slice', clove: 'clove', can: 'can', pack: 'pack', pinch: 'pinch',
};

export interface Food {
  id: string;
  name: string;
  category: Category;
  /** Typical quantity used when adding this food somewhere new. */
  defaultQuantity: number;
  defaultUnit: Unit;
  notes?: string;
  /** true for foods the user created (false/undefined = built-in). */
  custom?: boolean;
  /** Macros for `per` `unit` of this food (e.g. per 100 g). */
  nutrition?: Nutrition;
  /** Shop price: `amount` buys `per` `unit` (e.g. 3.50 per 1 kg). */
  price?: Price;
}

export const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat'] as const;
export type NutrientKey = (typeof NUTRIENTS)[number];
export const NUTRIENT_LABELS: Record<NutrientKey, string> = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
export const NUTRIENT_UNITS: Record<NutrientKey, string> = { kcal: 'kcal', protein: 'g', carbs: 'g', fat: 'g' };
export type Macros = Record<NutrientKey, number>;
/** null = unknown (not entered), which is different from 0. */
export type MaybeMacros = Record<NutrientKey, number | null>;
export interface Nutrition extends MaybeMacros { per: number; unit: Unit }
/** Values captured when the entry was logged, so later food/recipe edits never change history. */
export interface LoggedNutrition extends MaybeMacros {
  /** true when some ingredients had no data for a nutrient: values are a lower bound. */
  incomplete: boolean;
}
export interface Price { amount: number; per: number; unit: Unit }

export interface RecipeIngredient {
  foodId: string;
  quantity: number;
  unit: Unit;
  note?: string;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  emoji: string;
  servings: number;
  ingredients: RecipeIngredient[];
  instructions?: string;
  prepMinutes?: number;
  custom?: boolean;
  // Future: favorite?: boolean; tags?: string[]
}

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABELS: Record<Day, string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday',
  fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
};

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Slot = (typeof SLOTS)[number];
export const SLOT_LABELS: Record<Slot, string> = {
  breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks',
};

/** A meal someone intends to cook, at a chosen number of servings. */
export interface MealSelection {
  id: string;
  recipeId: string;
  servings: number;
}

export type WeekPlan = Record<Day, Record<Slot, MealSelection[]>>;

export interface GroceryItem {
  id: string;
  foodId?: string;
  name: string;
  category: Category;
  /** null = no quantity specified (e.g. "some basil"). */
  quantity: number | null;
  unit: Unit | null;
  checked: boolean;
  source: 'generated' | 'manual';
  /** Recipe names that contributed (generated items only). */
  fromRecipes?: string[];
  /** Manual price override for this whole line, in settings.currency. Absent = use the food's price estimate. */
  price?: number;
}

export interface PantryItem {
  id: string;
  foodId: string;
  quantity: number;
  unit: Unit;
  available: boolean;
}

/** Something eaten on a date (YYYY-MM-DD): a recipe portion or a plain food amount. */
export type LogEntry =
  | (LogBase & { kind: 'recipe'; recipeId: string; servings: number })
  | (LogBase & { kind: 'food'; foodId: string; quantity: number; unit: Unit });
/** Consumed meals only; independent of planned meals (week/quick). Name and nutrition are snapshots. */
interface LogBase { id: string; date: string; slot: Slot; name: string; nutrition: LoggedNutrition }

export const MUSCLES = ['chest', 'back', 'shoulders', 'arms', 'legs', 'glutes', 'core', 'full_body', 'cardio'] as const;
export type Muscle = (typeof MUSCLES)[number];
export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', arms: 'Arms', legs: 'Legs', glutes: 'Glutes',
  core: 'Core', full_body: 'Full body', cardio: 'Cardio',
};
export const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'kettlebell', 'bodyweight', 'band', 'other'] as const;
export type Equipment = (typeof EQUIPMENT)[number];
export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', kettlebell: 'Kettlebell',
  bodyweight: 'Bodyweight', band: 'Band', other: 'Other',
};

export interface Exercise { id: string; name: string; muscle: Muscle; equipment: Equipment; custom?: boolean }

/** All stored weights are kilograms; settings.weightUnit only affects display and input. */
export interface PlannedSet { reps: number; weight?: number }
export interface RoutineExercise { exerciseId: string; sets: PlannedSet[] }
/** A reusable plan. Never referenced by completed sessions' values. */
export interface Routine { id: string; name: string; notes?: string; exercises: RoutineExercise[] }

/** weight in kg; 0 means bodyweight. */
export interface WorkoutSet { reps: number; weight: number; notes?: string }
/** name is a snapshot so history survives exercise edits/deletion. */
export interface WorkoutExercise { name: string; exerciseId?: string; sets: WorkoutSet[] }
/** A completed session (history). */
export interface Workout {
  id: string;
  date: string;
  name: string;
  exercises: WorkoutExercise[];
  /** Routine it was started from, for reference only. */
  routineId?: string;
  durationMin?: number;
  notes?: string;
}
/** The session in progress; sets are ticked off as they are completed. */
export interface ActiveWorkout extends Omit<Workout, 'exercises'> {
  exercises: (Omit<WorkoutExercise, 'sets'> & { sets: (WorkoutSet & { done: boolean })[] })[];
  startedAt: string;
}

/** Body measurement; weight in kg. */
export interface BodyEntry { id: string; date: string; weight: number }

export interface Goals extends Macros {
  /** null = no grocery budget set. */
  weeklyBudget: number | null;
}

export type ListSource = 'quick' | 'week' | 'both';
export type ThemePref = 'system' | 'light' | 'dark';

export interface Settings {
  theme: ThemePref;
  listSource: ListSource;
  subtractPantry: boolean;
  keepManualItems: boolean;
  weightUnit: 'kg' | 'lb';
  /** ISO 4217 code used to format prices. */
  currency: string;
}

export interface AppData {
  version: number;
  foods: Food[];
  recipes: Recipe[];
  quick: MealSelection[];
  week: WeekPlan;
  grocery: GroceryItem[];
  pantry: PantryItem[];
  settings: Settings;
  lastGeneratedAt?: string;
  log: LogEntry[];
  exercises: Exercise[];
  routines: Routine[];
  workouts: Workout[];
  /** null when no workout is in progress. */
  activeWorkout: ActiveWorkout | null;
  body: BodyEntry[];
  goals: Goals;
}

export const DATA_VERSION = 2;
