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

export interface Nutrition { per: number; unit: Unit; kcal: number; protein: number; carbs: number; fat: number }
export interface Price { amount: number; per: number; unit: Unit }
export type Macros = Pick<Nutrition, 'kcal' | 'protein' | 'carbs' | 'fat'>;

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
  | { id: string; date: string; slot: Slot; kind: 'recipe'; recipeId: string; servings: number }
  | { id: string; date: string; slot: Slot; kind: 'food'; foodId: string; quantity: number; unit: Unit };

/** weight is in settings.weightUnit; 0 means bodyweight. */
export interface WorkoutSet { reps: number; weight: number }
export interface WorkoutExercise { name: string; sets: WorkoutSet[] }
export interface Workout {
  id: string;
  date: string;
  name: string;
  exercises: WorkoutExercise[];
  durationMin?: number;
  notes?: string;
}

/** Body measurement; weight in settings.weightUnit. */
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
  workouts: Workout[];
  body: BodyEntry[];
  goals: Goals;
}

export const DATA_VERSION = 2;
