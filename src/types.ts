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
  'restaurant',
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
  restaurant: 'Restaurants',
  other: 'Other',
};

export const UNITS = [
  'g', 'kg', 'oz', 'lb',
  'ml', 'l', 'tsp', 'tbsp', 'cup', 'fl_oz',
  'piece', 'slice', 'clove', 'can', 'pack', 'pinch', 'serving',
] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABELS: Record<Unit, string> = {
  g: 'g', kg: 'kg', oz: 'oz', lb: 'lb',
  ml: 'ml', l: 'L', tsp: 'tsp', tbsp: 'tbsp', cup: 'cup', fl_oz: 'fl oz',
  piece: 'pc', slice: 'slice', clove: 'clove', can: 'can', pack: 'pack', pinch: 'pinch', serving: 'serving',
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
  /** Set when the food was copied from the bundled USDA catalog and its values are unedited. */
  source?: FoodSource;
  favorite?: boolean;
  /** Household measures in grams (from USDA), used as quick serving sizes. */
  portions?: Portion[];
  /**
   * Verified gram weights for non-mass units, each taken from a USDA household measure
   * (e.g. 1 clove = 3 g, 1 tbsp = 13.5 g). A volume entry also converts other volume units.
   * Units without an entry have no conversion: their nutrition stays unknown.
   */
  unitWeights?: UnitWeight[];
  /** Set when the food was copied from the bundled restaurant library and its values are unedited. */
  restaurant?: RestaurantRef;
}

/** A menu item from the bundled restaurant library: `item` is its id there, `retrieved` the date its values were published/read. */
export interface RestaurantRef { chain: string; item: string; retrieved: string }

export interface FoodSource { dataset: 'foundation' | 'sr_legacy'; fdcId: number; version: string }
export interface Portion { label: string; grams: number }
/** `grams` for one `unit`, from the USDA measure named in `label`. */
export interface UnitWeight { unit: Unit; grams: number; label: string }

export const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat'] as const;
export type NutrientKey = (typeof NUTRIENTS)[number];
export const NUTRIENT_LABELS: Record<NutrientKey, string> = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
export const NUTRIENT_UNITS: Record<NutrientKey, string> = { kcal: 'kcal', protein: 'g', carbs: 'g', fat: 'g' };
export type Macros = Record<NutrientKey, number>;
/** null = unknown (not entered), which is different from 0. */
export type MaybeMacros = Record<NutrientKey, number | null>;

/** Nutrients beyond the core four. A key that is absent is unknown; it is never assumed to be 0. */
export const EXTRA_NUTRIENTS = ['fiber', 'sugar', 'sodium', 'satFat', 'cholesterol', 'potassium', 'calcium', 'iron', 'magnesium', 'zinc', 'vitC', 'vitA', 'vitD', 'vitB12', 'folate'] as const;
export type ExtraKey = (typeof EXTRA_NUTRIENTS)[number];
export type Extras = Partial<Record<ExtraKey, number>>;
export const EXTRA_LABELS: Record<ExtraKey, string> = {
  fiber: 'Fiber', sugar: 'Sugars', sodium: 'Sodium', satFat: 'Saturated fat', cholesterol: 'Cholesterol', potassium: 'Potassium',
  calcium: 'Calcium', iron: 'Iron', magnesium: 'Magnesium', zinc: 'Zinc', vitC: 'Vitamin C', vitA: 'Vitamin A (RAE)', vitD: 'Vitamin D',
  vitB12: 'Vitamin B12', folate: 'Folate (DFE)',
};
export const EXTRA_UNITS: Record<ExtraKey, string> = {
  fiber: 'g', sugar: 'g', sodium: 'mg', satFat: 'g', cholesterol: 'mg', potassium: 'mg', calcium: 'mg', iron: 'mg', magnesium: 'mg',
  zinc: 'mg', vitC: 'mg', vitA: 'µg', vitD: 'µg', vitB12: 'µg', folate: 'µg',
};
/** Extras recorded in diary snapshots and shown in daily totals (and editable in the food editor). */
export const DIARY_EXTRAS = ['fiber', 'sugar', 'sodium'] as const satisfies readonly ExtraKey[];

export interface Nutrition extends MaybeMacros { per: number; unit: Unit; extra?: Extras }
/** Values captured when the entry was logged, so later food/recipe edits never change history. */
export interface LoggedNutrition extends MaybeMacros {
  /** true when some ingredients had no data for a nutrient: values are a lower bound. */
  incomplete: boolean;
  /** Known DIARY_EXTRAS only; absent keys are unknown. */
  extra?: Extras;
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
  favorite?: boolean;
  tags?: RecipeTag[];
}

export const RECIPE_TAGS = ['breakfast', 'main', 'side', 'snack', 'meal-prep'] as const;
export type RecipeTag = (typeof RECIPE_TAGS)[number];
export const RECIPE_TAG_LABELS: Record<RecipeTag, string> = {
  breakfast: 'Breakfast', main: 'Lunch & dinner', side: 'Sides', snack: 'Snacks', 'meal-prep': 'Meal prep',
};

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

/** What a set records: reps × weight, reps (optionally with added weight), a hold time, or cardio time and distance. */
export const MEASURES = ['weight', 'bodyweight', 'time', 'cardio'] as const;
export type Measure = (typeof MEASURES)[number];
export const MEASURE_LABELS: Record<Measure, string> = { weight: 'Weight × reps', bodyweight: 'Bodyweight reps', time: 'Timed hold', cardio: 'Cardio (time, distance)' };
export const MOVEMENTS = ['push', 'pull', 'squat', 'hinge', 'lunge', 'carry', 'isolation', 'core', 'power', 'cardio'] as const;
export type Movement = (typeof MOVEMENTS)[number];
export const MOVEMENT_LABELS: Record<Movement, string> = {
  push: 'Push', pull: 'Pull', squat: 'Squat', hinge: 'Hinge', lunge: 'Lunge', carry: 'Carry', isolation: 'Isolation', core: 'Core', power: 'Power', cardio: 'Cardio',
};

/** measure: absent on exercises saved before data version 6 (the library's value, else weight × reps, applies). */
export interface Exercise { id: string; name: string; muscle: Muscle; equipment: Equipment; custom?: boolean; measure?: Measure }

/** All stored weights are kilograms; settings.weightUnit only affects display and input. */
/** reps is the target (or low end of repsMax's range); seconds is a timed target; cardio targets minutes as seconds. */
export interface PlannedSet { reps: number; repsMax?: number; weight?: number; seconds?: number }
export interface RoutineExercise { exerciseId: string; sets: PlannedSet[] }
/** A reusable plan. Never referenced by completed sessions' values. */
export interface Routine { id: string; name: string; notes?: string; exercises: RoutineExercise[] }

/** weight in kg; 0 means bodyweight. seconds: hold or cardio duration. distance in km (cardio). reps is 0 for timed and cardio sets. */
export interface WorkoutSet { reps: number; weight: number; seconds?: number; distance?: number; notes?: string }
/** name and measure are snapshots so history survives exercise edits/deletion. */
export interface WorkoutExercise { name: string; exerciseId?: string; measure?: Measure; sets: WorkoutSet[] }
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
  /** target: the plan it came from, e.g. "3 × 8–12", shown while logging. */
  exercises: (Omit<WorkoutExercise, 'sets'> & { target?: string; sets: (WorkoutSet & { done: boolean })[] })[];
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
  /** Rest timer after a completed set, in seconds; 0 = off. */
  restSec: number;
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
  /** Ids of built-in recipes the user deleted, so new starter recipes are offered without bringing them back. */
  removedStarters?: string[];
}

export const DATA_VERSION = 6;
