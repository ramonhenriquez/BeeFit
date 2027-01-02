import type { AppData, BodyEntry, Category, Food, Goals, GroceryItem, LogEntry, LoggedNutrition, MealSelection, MaybeMacros, Nutrition, PantryItem, Price, Recipe, Settings, Unit, WeekPlan, Workout, Exercise, Routine, ActiveWorkout, WorkoutExercise, Extras, ExtraKey, FoodSource, Portion, RecipeTag, UnitWeight } from '../types';
import { CATEGORIES, DATA_VERSION, RECIPE_TAGS, DAYS, DIARY_EXTRAS, EQUIPMENT, EXTRA_NUTRIENTS, MEASURES, MUSCLES, NUTRIENTS, SLOTS, UNITS } from '../types';
import { DEFAULT_EXERCISES, missingLibraryExercises } from '../data/exercises';
import { SEED_FOODS, SEED_RECIPES } from '../data/seed';
import { addLibraryRecipes, applyStarterNutrition, LIBRARY_RECIPES } from './starter';

// ---------------------------------------------------------------------------
// Keep raw bytes at the storage boundary so failed parsing never erases them.
// Operations are synchronous and must throw on failure. Async storage and
// migrations need a separately reviewed contract.
// ---------------------------------------------------------------------------

export interface StorageAdapter {
  load(): string | null;
  save(raw: string): void;
  backup(raw: string): void;
  loadBackup(): string | null;
}

export const STORAGE_KEY = 'larder:data:v1';
export const RECOVERY_KEY = 'larder:recovery:v1';

function browserStorage(): Storage {
  const storage = globalThis.localStorage;
  if (!storage) throw new Error('Browser storage is unavailable.');
  return storage;
}

export const localStorageAdapter: StorageAdapter = {
  load() {
    return browserStorage().getItem(STORAGE_KEY);
  },
  save(raw) {
    browserStorage().setItem(STORAGE_KEY, raw);
  },
  backup(raw) {
    browserStorage().setItem(RECOVERY_KEY, raw);
  },
  loadBackup() {
    return browserStorage().getItem(RECOVERY_KEY);
  },
};

export function emptyWeek(): WeekPlan {
  const w = {} as WeekPlan;
  for (const d of DAYS) {
    w[d] = { breakfast: [], lunch: [], dinner: [], snack: [] };
  }
  return w;
}

/** New users start with verified USDA values on the starter foods and the full recipe library. */
export function createDefaultData(): AppData {
  const base: AppData = {
    version: DATA_VERSION,
    foods: applyStarterNutrition(SEED_FOODS.map((f) => ({ ...f }))),
    recipes: SEED_RECIPES.map((r) => ({ ...r, ingredients: r.ingredients.map((i) => ({ ...i })) })),
    quick: [],
    week: emptyWeek(),
    grocery: [],
    pantry: [],
    settings: { ...DEFAULT_SETTINGS },
    log: [],
    exercises: DEFAULT_EXERCISES(),
    routines: [],
    workouts: [],
    activeWorkout: null,
    body: [],
    goals: { ...DEFAULT_GOALS },
  };
  return addLibraryRecipes(base, LIBRARY_RECIPES);
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark', listSource: 'both', subtractPantry: true, keepManualItems: true, weightUnit: 'kg', currency: 'USD', restSec: 90,
};
export const DEFAULT_GOALS: Goals = { kcal: 2200, protein: 140, carbs: 250, fat: 70, weeklyBudget: null };

// ---- Validation -----------------------------------------------------------
// Imported JSON is untrusted: check shapes field by field and throw a clear
// error message rather than letting bad data crash the UI later.

export class ImportError extends Error {}
export class NewerVersionError extends ImportError {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isUnit = (v: unknown): v is Unit => isStr(v) && (UNITS as readonly string[]).includes(v);
const isCat = (v: unknown): v is Category => isStr(v) && (CATEGORIES as readonly string[]).includes(v);

// Reject damaged or unsupported v1 fields instead of repairing/dropping data.
// Schema changes need explicit migrations, not defaults at the read boundary.
function object(v: unknown, name: string, keys: readonly string[]): Record<string, unknown> {
  if (!isObj(v)) throw new ImportError(`"${name}" should be an object.`);
  for (const key of Object.keys(v)) {
    if (!keys.includes(key)) throw new ImportError(`"${name}.${key}" is not supported by this data version.`);
  }
  return v;
}

function field<T>(v: unknown, name: string, check: (x: unknown) => x is T): T {
  if (!check(v)) throw new ImportError(`"${name}" is missing or invalid.`);
  return v;
}

function optional<T>(v: unknown, name: string, check: (x: unknown) => x is T): T | undefined {
  return v === undefined ? undefined : field(v, name, check);
}

const isName = (v: unknown): v is string => isStr(v) && v.trim().length > 0;
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isPositive = (v: unknown): v is number => isNum(v) && v > 0;
const isNonNegative = (v: unknown): v is number => isNum(v) && v >= 0;
const isTheme = (v: unknown): v is AppData['settings']['theme'] => v === 'system' || v === 'light' || v === 'dark';
const isSource = (v: unknown): v is AppData['settings']['listSource'] => v === 'quick' || v === 'week' || v === 'both';

function arr<T>(v: unknown, name: string, check: (x: unknown, i: number) => T): T[] {
  if (!Array.isArray(v)) throw new ImportError(`"${name}" should be a list.`);
  return Array.from(v, (x, i) => check(x, i));
}

const isDate = (v: unknown): v is string => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isSlot = (v: unknown): v is LogEntry['slot'] => isStr(v) && (SLOTS as readonly string[]).includes(v);
const isCurrency = (v: unknown): v is string => isStr(v) && /^[A-Z]{3}$/.test(v);

const isMaybeAmount = (v: unknown): v is number | null => v === null || isNonNegative(v);

/** Every nutrient key must be present: null (unknown) is stored explicitly, never inferred from absence. */
function macros(x: Record<string, unknown>, name: string): MaybeMacros {
  const out = {} as MaybeMacros;
  for (const k of NUTRIENTS) out[k] = field(x[k], `${name}.${k}`, isMaybeAmount);
  return out;
}

/** Optional extra nutrients (v3+): only known keys, each a number >= 0. Absent = unknown. */
function extras(v: unknown, name: string, keys: readonly string[]): Extras {
  const x = object(v, name, keys);
  const out: Extras = {};
  for (const k of Object.keys(x)) out[k as ExtraKey] = field(x[k], `${name}.${k}`, isNonNegative);
  return out;
}

function nutrition(v: unknown, name: string, version: number): Nutrition {
  const x = object(v, name, ['per', 'unit', ...NUTRIENTS, ...(version >= 3 ? ['extra'] : [])]);
  const out: Nutrition = { per: field(x.per, `${name}.per`, isPositive), unit: field(x.unit, `${name}.unit`, isUnit), ...macros(x, name) };
  if (x.extra !== undefined) out.extra = extras(x.extra, `${name}.extra`, EXTRA_NUTRIENTS);
  return out;
}

function loggedNutrition(v: unknown, name: string, version: number): LoggedNutrition {
  const x = object(v, name, [...NUTRIENTS, 'incomplete', ...(version >= 3 ? ['extra'] : [])]);
  const out: LoggedNutrition = { ...macros(x, name), incomplete: field(x.incomplete, `${name}.incomplete`, isBool) };
  if (x.extra !== undefined) out.extra = extras(x.extra, `${name}.extra`, DIARY_EXTRAS);
  return out;
}

function foodSource(v: unknown, name: string): FoodSource {
  const x = object(v, name, ['dataset', 'fdcId', 'version']);
  return {
    dataset: field(x.dataset, `${name}.dataset`, (d): d is FoodSource['dataset'] => d === 'foundation' || d === 'sr_legacy'),
    fdcId: field(x.fdcId, `${name}.fdcId`, (n): n is number => Number.isInteger(n) && (n as number) > 0),
    version: field(x.version, `${name}.version`, isName),
  };
}

function portions(v: unknown, name: string): Portion[] {
  return arr(v, name, (p, i) => {
    const x = object(p, `${name}[${i}]`, ['label', 'grams']);
    return { label: field(x.label, `${name}[${i}].label`, isName), grams: field(x.grams, `${name}[${i}].grams`, isPositive) };
  });
}

function price(v: unknown, name: string): Price {
  const x = object(v, name, ['amount', 'per', 'unit']);
  return {
    amount: field(x.amount, `${name}.amount`, isNonNegative),
    per: field(x.per, `${name}.per`, isPositive), unit: field(x.unit, `${name}.unit`, isUnit),
  };
}

const FOOD_KEYS_V1 = ['id', 'name', 'category', 'defaultQuantity', 'defaultUnit', 'notes', 'custom'];
const FOOD_KEYS_V2 = [...FOOD_KEYS_V1, 'nutrition', 'price'];
const FOOD_KEYS_V3 = [...FOOD_KEYS_V2, 'source', 'favorite', 'portions'];
const FOOD_KEYS_V4 = [...FOOD_KEYS_V3, 'unitWeights'];
const FOOD_KEYS_V5 = [...FOOD_KEYS_V4, 'restaurant'];

function unitWeights(v: unknown, name: string): UnitWeight[] {
  const out = arr(v, name, (w, i) => {
    const x = object(w, `${name}[${i}]`, ['unit', 'grams', 'label']);
    return { unit: field(x.unit, `${name}[${i}].unit`, isUnit), grams: field(x.grams, `${name}[${i}].grams`, isPositive), label: field(x.label, `${name}[${i}].label`, isName) };
  });
  if (out.some((w) => ['g', 'kg', 'oz', 'lb'].includes(w.unit))) throw new ImportError(`${name} cannot give a weight for a weight unit.`);
  return out;
}

function food(v: unknown, i: number, version: number): Food {
  const name = `foods[${i}]`;
  const x = object(v, name, version === 1 ? FOOD_KEYS_V1 : version === 2 ? FOOD_KEYS_V2 : version === 3 ? FOOD_KEYS_V3 : version === 4 ? FOOD_KEYS_V4 : FOOD_KEYS_V5);
  const out: Food = {
    id: field(x.id, `${name}.id`, isName), name: field(x.name, `${name}.name`, isName),
    category: field(x.category, `${name}.category`, isCat),
    defaultQuantity: field(x.defaultQuantity, `${name}.defaultQuantity`, isPositive),
    defaultUnit: field(x.defaultUnit, `${name}.defaultUnit`, isUnit),
    notes: optional(x.notes, `${name}.notes`, isStr),
    custom: optional(x.custom, `${name}.custom`, isBool),
  };
  if (x.nutrition !== undefined) out.nutrition = nutrition(x.nutrition, `${name}.nutrition`, version);
  if (x.price !== undefined) out.price = price(x.price, `${name}.price`);
  if (x.source !== undefined) out.source = foodSource(x.source, `${name}.source`);
  if (x.favorite !== undefined) out.favorite = field(x.favorite, `${name}.favorite`, isBool);
  if (x.portions !== undefined) out.portions = portions(x.portions, `${name}.portions`);
  if (x.unitWeights !== undefined) out.unitWeights = unitWeights(x.unitWeights, `${name}.unitWeights`);
  if (x.restaurant !== undefined) {
    const r = object(x.restaurant, `${name}.restaurant`, ['chain', 'item', 'retrieved']);
    out.restaurant = { chain: field(r.chain, `${name}.restaurant.chain`, isName), item: field(r.item, `${name}.restaurant.item`, isName), retrieved: field(r.retrieved, `${name}.restaurant.retrieved`, isName) };
  }
  // Restaurant foods, their category and the serving unit arrived in v5.
  if (version < 5 && (out.category === 'restaurant' || out.defaultUnit === 'serving' || out.nutrition?.unit === 'serving')) {
    throw new ImportError(`"${name}" uses a restaurant category or serving unit, which this data version does not support.`);
  }
  return out;
}

function logEntry(v: unknown, i: number, version: number): LogEntry {
  const name = `log[${i}]`;
  const shared = ['id', 'date', 'slot', 'kind', 'name', 'nutrition'];
  const base = object(v, name, [...shared, 'recipeId', 'servings', 'foodId', 'quantity', 'unit']);
  const common = {
    id: field(base.id, `${name}.id`, isName), date: field(base.date, `${name}.date`, isDate),
    slot: field(base.slot, `${name}.slot`, isSlot), name: field(base.name, `${name}.name`, isName),
    nutrition: loggedNutrition(base.nutrition, `${name}.nutrition`, version),
  };
  if (base.kind === 'recipe') {
    object(v, name, [...shared, 'recipeId', 'servings']);
    return { ...common, kind: 'recipe', recipeId: field(base.recipeId, `${name}.recipeId`, isName),
      servings: field(base.servings, `${name}.servings`, isPositive) };
  }
  if (base.kind === 'food') {
    object(v, name, [...shared, 'foodId', 'quantity', 'unit']);
    return { ...common, kind: 'food', foodId: field(base.foodId, `${name}.foodId`, isName),
      quantity: field(base.quantity, `${name}.quantity`, isPositive), unit: field(base.unit, `${name}.unit`, isUnit) };
  }
  throw new ImportError(`"${name}.kind" is missing or invalid.`);
}

const isMeasure = (m: unknown): m is Exercise['measure'] & string => isStr(m) && (MEASURES as readonly string[]).includes(m);

function exercise(v: unknown, i: number, ver: number): Exercise {
  const name = `exercises[${i}]`;
  const x = object(v, name, ver >= 6 ? ['id', 'name', 'muscle', 'equipment', 'custom', 'measure'] : ['id', 'name', 'muscle', 'equipment', 'custom']);
  return {
    id: field(x.id, `${name}.id`, isName), name: field(x.name, `${name}.name`, isName),
    muscle: field(x.muscle, `${name}.muscle`, (m): m is Exercise['muscle'] => isStr(m) && (MUSCLES as readonly string[]).includes(m)),
    equipment: field(x.equipment, `${name}.equipment`, (m): m is Exercise['equipment'] => isStr(m) && (EQUIPMENT as readonly string[]).includes(m)),
    custom: optional(x.custom, `${name}.custom`, isBool),
    measure: optional(x.measure, `${name}.measure`, isMeasure),
  };
}

function routine(v: unknown, i: number, ver: number): Routine {
  const name = `routines[${i}]`;
  const x = object(v, name, ['id', 'name', 'notes', 'exercises']);
  return {
    id: field(x.id, `${name}.id`, isName), name: field(x.name, `${name}.name`, isName),
    notes: optional(x.notes, `${name}.notes`, isStr),
    exercises: arr(x.exercises, `${name}.exercises`, (v, j) => {
      const label = `${name}.exercises[${j}]`;
      const e = object(v, label, ['exerciseId', 'sets']);
      return {
        exerciseId: field(e.exerciseId, `${label}.exerciseId`, isName),
        sets: arr(e.sets, `${label}.sets`, (v, k) => {
          const sl = `${label}.sets[${k}]`;
          const st = object(v, sl, ver >= 6 ? ['reps', 'repsMax', 'weight', 'seconds'] : ['reps', 'weight']);
          return {
            reps: field(st.reps, `${sl}.reps`, isNonNegative), repsMax: optional(st.repsMax, `${sl}.repsMax`, isNonNegative),
            weight: optional(st.weight, `${sl}.weight`, isNonNegative), seconds: optional(st.seconds, `${sl}.seconds`, isNonNegative),
          };
        }),
      };
    }),
  };
}

function sessionExercises<D extends boolean>(v: unknown, name: string, draft: D, ver: number) {
  return arr(v, `${name}.exercises`, (v, j) => {
    const label = `${name}.exercises[${j}]`;
    const e = object(v, label, ver < 6 ? ['name', 'exerciseId', 'sets'] : draft ? ['name', 'exerciseId', 'measure', 'target', 'sets'] : ['name', 'exerciseId', 'measure', 'sets']);
    return {
      name: field(e.name, `${label}.name`, isName),
      exerciseId: optional(e.exerciseId, `${label}.exerciseId`, isName),
      measure: optional(e.measure, `${label}.measure`, isMeasure),
      ...(draft ? { target: optional(e.target, `${label}.target`, isStr) } : {}),
      sets: arr(e.sets, `${label}.sets`, (v, k) => {
        const sl = `${label}.sets[${k}]`;
        const keys = ver >= 6 ? ['reps', 'weight', 'seconds', 'distance', 'notes'] : ['reps', 'weight', 'notes'];
        const st = object(v, sl, draft ? [...keys, 'done'] : keys);
        const set = {
          reps: field(st.reps, `${sl}.reps`, isNonNegative), weight: field(st.weight, `${sl}.weight`, isNonNegative),
          seconds: optional(st.seconds, `${sl}.seconds`, isNonNegative), distance: optional(st.distance, `${sl}.distance`, isNonNegative),
          notes: optional(st.notes, `${sl}.notes`, isStr),
        };
        return draft ? { ...set, done: field(st.done, `${sl}.done`, isBool) } : set;
      }),
    };
  });
}

const SESSION_KEYS = ['id', 'date', 'name', 'exercises', 'routineId', 'durationMin', 'notes'];

function sessionBase(x: Record<string, unknown>, name: string) {
  return {
    id: field(x.id, `${name}.id`, isName), date: field(x.date, `${name}.date`, isDate),
    name: field(x.name, `${name}.name`, isName),
    routineId: optional(x.routineId, `${name}.routineId`, isName),
    durationMin: optional(x.durationMin, `${name}.durationMin`, isNonNegative),
    notes: optional(x.notes, `${name}.notes`, isStr),
  };
}

function workout(v: unknown, i: number, ver: number): Workout {
  const name = `workouts[${i}]`;
  const x = object(v, name, SESSION_KEYS);
  return { ...sessionBase(x, name), exercises: sessionExercises(x.exercises, name, false, ver) as WorkoutExercise[] };
}

function activeWorkout(v: unknown, ver: number): ActiveWorkout | null {
  if (v === null) return null;
  const x = object(v, 'activeWorkout', [...SESSION_KEYS, 'startedAt']);
  return {
    ...sessionBase(x, 'activeWorkout'),
    startedAt: field(x.startedAt, 'activeWorkout.startedAt', isName),
    exercises: sessionExercises(x.exercises, 'activeWorkout', true, ver) as ActiveWorkout['exercises'],
  };
}

function bodyEntry(v: unknown, i: number): BodyEntry {
  const name = `body[${i}]`;
  const x = object(v, name, ['id', 'date', 'weight']);
  return { id: field(x.id, `${name}.id`, isName), date: field(x.date, `${name}.date`, isDate),
    weight: field(x.weight, `${name}.weight`, isPositive) };
}

function goals(v: unknown): Goals {
  const x = object(v, 'goals', ['kcal', 'protein', 'carbs', 'fat', 'weeklyBudget']);
  return {
    kcal: field(x.kcal, 'goals.kcal', isNonNegative), protein: field(x.protein, 'goals.protein', isNonNegative),
    carbs: field(x.carbs, 'goals.carbs', isNonNegative), fat: field(x.fat, 'goals.fat', isNonNegative),
    weeklyBudget: field(x.weeklyBudget, 'goals.weeklyBudget', (v): v is number | null => v === null || isNonNegative(v)),
  };
}

const isTag = (v: unknown): v is RecipeTag => (RECIPE_TAGS as readonly unknown[]).includes(v);

function recipe(v: unknown, i: number, version: number): Recipe {
  const name = `recipes[${i}]`;
  const x = object(v, name, ['id', 'name', 'description', 'emoji', 'servings', 'ingredients', 'instructions', 'prepMinutes', 'custom', ...(version >= 4 ? ['favorite', 'tags'] : [])]);
  const ingredients = arr(x.ingredients, `${name}.ingredients`, (v, j) => {
    const label = `Ingredient #${j + 1} of recipes[${i}]`;
    const g = object(v, label, ['foodId', 'quantity', 'unit', 'note']);
    return {
      foodId: field(g.foodId, `${label}.foodId`, isName),
      quantity: field(g.quantity, `${label}.quantity`, isPositive),
      unit: field(g.unit, `${label}.unit`, isUnit),
      note: optional(g.note, `${label}.note`, isStr),
    };
  });
  return {
    id: field(x.id, `${name}.id`, isName), name: field(x.name, `${name}.name`, isName),
    description: field(x.description, `${name}.description`, isStr),
    emoji: field(x.emoji, `${name}.emoji`, isStr),
    servings: field(x.servings, `${name}.servings`, isPositive), ingredients,
    instructions: optional(x.instructions, `${name}.instructions`, isStr),
    prepMinutes: optional(x.prepMinutes, `${name}.prepMinutes`, isNonNegative),
    custom: optional(x.custom, `${name}.custom`, isBool),
    ...(x.favorite !== undefined ? { favorite: field(x.favorite, `${name}.favorite`, isBool) } : {}),
    ...(x.tags !== undefined ? { tags: arr(x.tags, `${name}.tags`, (t, j) => field(t, `${name}.tags[${j}]`, isTag)) } : {}),
  };
}

function selections(v: unknown, name: string): MealSelection[] {
  return arr(v, name, (v, i) => {
    const label = `${name}[${i}]`;
    const x = object(v, label, ['id', 'recipeId', 'servings']);
    return {
      id: field(x.id, `${label}.id`, isName),
      recipeId: field(x.recipeId, `${label}.recipeId`, isName),
      servings: field(x.servings, `${label}.servings`, isPositive),
    };
  });
}

const GROCERY_KEYS_V1 = ['id', 'name', 'foodId', 'category', 'quantity', 'unit', 'checked', 'source', 'fromRecipes'];

function grocery(v: unknown, i: number, version: number): GroceryItem {
  const name = `grocery[${i}]`;
  const x = object(v, name, version === 1 ? GROCERY_KEYS_V1 : [...GROCERY_KEYS_V1, 'price']);
  const out: GroceryItem = {
    id: field(x.id, `${name}.id`, isName), name: field(x.name, `${name}.name`, isName),
    foodId: optional(x.foodId, `${name}.foodId`, isName),
    category: field(x.category, `${name}.category`, isCat),
    quantity: field(x.quantity, `${name}.quantity`, (v): v is number | null => v === null || isNonNegative(v)),
    unit: field(x.unit, `${name}.unit`, (v): v is Unit | null => v === null || isUnit(v)),
    checked: field(x.checked, `${name}.checked`, isBool),
    source: field(x.source, `${name}.source`, (v): v is GroceryItem['source'] => v === 'generated' || v === 'manual'),
    fromRecipes: x.fromRecipes === undefined ? undefined
      : arr(x.fromRecipes, `${name}.fromRecipes`, (v, j) => field(v, `${name}.fromRecipes[${j}]`, isStr)),
  };
  if (x.price !== undefined) out.price = field(x.price, `${name}.price`, isNonNegative);
  return out;
}

function pantry(v: unknown, i: number): PantryItem {
  const name = `pantry[${i}]`;
  const x = object(v, name, ['id', 'foodId', 'quantity', 'unit', 'available']);
  return {
    id: field(x.id, `${name}.id`, isName), foodId: field(x.foodId, `${name}.foodId`, isName),
    quantity: field(x.quantity, `${name}.quantity`, isNonNegative),
    unit: field(x.unit, `${name}.unit`, isUnit), available: field(x.available, `${name}.available`, isBool),
  };
}

const TOP_KEYS_V1 = ['version', 'foods', 'recipes', 'quick', 'week', 'grocery', 'pantry', 'settings', 'lastGeneratedAt'];
const TOP_KEYS_V2 = [...TOP_KEYS_V1, 'log', 'exercises', 'routines', 'workouts', 'activeWorkout', 'body', 'goals'];
const SETTINGS_KEYS_V1 = ['theme', 'listSource', 'subtractPantry', 'keepManualItems'];
const SETTINGS_KEYS_V2 = [...SETTINGS_KEYS_V1, 'weightUnit', 'currency'];
const SETTINGS_KEYS_V6 = [...SETTINGS_KEYS_V2, 'restSec'];

/**
 * Parse supported data without coercion, omission or automatic repair.
 * v1 is validated against the v1 schema, then migrated explicitly to v2:
 * new collections start empty and new settings take documented defaults.
 */
export function parseAppData(input: unknown): AppData {
  if (!isObj(input)) throw new ImportError('This file is not a BeeFit backup.');
  if (!Array.isArray(input.foods) || !Array.isArray(input.recipes)) {
    throw new ImportError('This file is not a BeeFit backup: it has no foods or recipes.');
  }
  if (isNum(input.version) && input.version > DATA_VERSION) {
    throw new NewerVersionError('This backup was made by a newer version of the app.');
  }
  if (input.version !== 1 && input.version !== 2 && input.version !== 3 && input.version !== 4 && input.version !== 5 && input.version !== DATA_VERSION) {
    throw new ImportError('This backup has an unsupported or missing data version.');
  }
  const v = input.version;
  object(input, 'backup', v === 1 ? TOP_KEYS_V1 : v < 4 ? TOP_KEYS_V2 : [...TOP_KEYS_V2, 'removedStarters']);
  const sourceWeek = object(input.week, 'week', DAYS);
  const week = emptyWeek();
  for (const d of DAYS) {
    const day = object(sourceWeek[d], `week.${d}`, SLOTS);
    for (const s of SLOTS) week[d][s] = selections(day[s], `week.${d}.${s}`);
  }
  const s = object(input.settings, 'settings', v === 1 ? SETTINGS_KEYS_V1 : v < 6 ? SETTINGS_KEYS_V2 : SETTINGS_KEYS_V6);
  // Earlier versions get the library exercises added after the original 26; deleted originals stay deleted.
  const exercises = v === 1 ? DEFAULT_EXERCISES() : arr(input.exercises, 'exercises', (x, i) => exercise(x, i, v));
  return {
    version: DATA_VERSION,
    foods: arr(input.foods, 'foods', (x, i) => food(x, i, v)), recipes: arr(input.recipes, 'recipes', (x, i) => recipe(x, i, v)),
    quick: selections(input.quick, 'quick'), week,
    grocery: arr(input.grocery, 'grocery', (x, i) => grocery(x, i, v)), pantry: arr(input.pantry, 'pantry', pantry),
    settings: {
      theme: field(s.theme, 'settings.theme', isTheme),
      listSource: field(s.listSource, 'settings.listSource', isSource),
      subtractPantry: field(s.subtractPantry, 'settings.subtractPantry', isBool),
      keepManualItems: field(s.keepManualItems, 'settings.keepManualItems', isBool),
      weightUnit: v === 1 ? DEFAULT_SETTINGS.weightUnit
        : field(s.weightUnit, 'settings.weightUnit', (x): x is Settings['weightUnit'] => x === 'kg' || x === 'lb'),
      currency: v === 1 ? DEFAULT_SETTINGS.currency : field(s.currency, 'settings.currency', isCurrency),
      restSec: v < 6 ? DEFAULT_SETTINGS.restSec : field(s.restSec, 'settings.restSec', isNonNegative),
    },
    lastGeneratedAt: optional(input.lastGeneratedAt, 'lastGeneratedAt', isStr),
    log: v === 1 ? [] : arr(input.log, 'log', (x, i) => logEntry(x, i, v)),
    exercises: v > 1 && v < 6 ? [...exercises, ...missingLibraryExercises(exercises)] : exercises,
    routines: v === 1 ? [] : arr(input.routines, 'routines', (x, i) => routine(x, i, v)),
    workouts: v === 1 ? [] : arr(input.workouts, 'workouts', (x, i) => workout(x, i, v)),
    activeWorkout: v === 1 ? null : activeWorkout(input.activeWorkout, v),
    body: v === 1 ? [] : arr(input.body, 'body', bodyEntry),
    goals: v === 1 ? { ...DEFAULT_GOALS } : goals(input.goals),
    ...(input.removedStarters !== undefined ? { removedStarters: arr(input.removedStarters, 'removedStarters', (x, i) => field(x, `removedStarters[${i}]`, isName)) } : {}),
  };
}
