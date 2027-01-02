import raw from '../data/restaurants';
import type { Food } from '../types';

// ---------------------------------------------------------------------------
// Bundled restaurant library: official US nutrition per menu item, read-only and
// offline. Like the USDA catalog, an item becomes one of the user's foods (id
// `rest-<item id>`) the first time it is used, so favorites, recents, remembered
// servings and backups work unchanged. Restaurant foods are for the diary only:
// they never appear as recipe ingredients, pantry items or grocery lines.
// ---------------------------------------------------------------------------

export interface RestaurantChain {
  id: string; name: string; url: string; retrieved: string; basis: string;
  /** Other spellings people search for (e.g. "mcdonalds"). */
  aliases?: string;
  /** true when values are USDA lab analyses (SR Legacy) rather than the chain's own published values. */
  usda?: boolean;
}
export interface RestaurantItem {
  id: string;
  chain: string;
  /** Menu name, including size or variant (e.g. "French fries, medium"). */
  name: string;
  group: string;
  /** Serving as published (e.g. "183 g"). */
  serving: string;
  grams?: number;
  /** USDA FoodData Central id, for items from SR Legacy. */
  fdcId?: number;
  /** Per one serving. A core value of null, or a missing extra, was not published as a number. */
  n: { kcal: number; protein: number | null; carbs: number | null; fat: number | null; fiber?: number; sugar?: number; sodium?: number; satFat?: number; cholesterol?: number };
}

const data = raw as { chains: RestaurantChain[]; items: RestaurantItem[] };
export const RESTAURANT_CHAINS: readonly RestaurantChain[] = data.chains;
export const RESTAURANT_ITEMS: readonly RestaurantItem[] = data.items;
const CHAIN_BY_ID = new Map(data.chains.map((c) => [c.id, c]));
const ITEM_BY_ID = new Map(data.items.map((i) => [i.id, i]));

export const chainOf = (id: string) => CHAIN_BY_ID.get(id);
export const restaurantItem = (id: string) => ITEM_BY_ID.get(id);
export const restaurantFoodId = (itemId: string) => `rest-${itemId}`;

/** Display name: the menu name, with the chain added when the name doesn't already say it. */
export function restaurantName(item: RestaurantItem): string {
  const chain = CHAIN_BY_ID.get(item.chain)?.name ?? item.chain;
  return item.name.toLowerCase().includes(chain.toLowerCase()) ? item.name : `${item.name} (${chain})`;
}

/** Text searched for an item: its name, chain and menu group. */
export const restaurantSearchText = (item: RestaurantItem) => { const c = CHAIN_BY_ID.get(item.chain); return `${c?.name ?? ''} ${c?.aliases ?? ''} ${item.group}`; };

export function restaurantToFood(item: RestaurantItem): Food {
  const { kcal, protein, carbs, fat, ...extra } = item.n;
  const chain = CHAIN_BY_ID.get(item.chain)!;
  return {
    id: restaurantFoodId(item.id), name: restaurantName(item), category: 'restaurant', defaultQuantity: 1, defaultUnit: 'serving',
    notes: `1 serving = ${item.serving}.`,
    nutrition: { per: 1, unit: 'serving', kcal, protein, carbs, fat, ...(Object.keys(extra).length ? { extra } : {}) },
    restaurant: { chain: chain.id, item: item.id, retrieved: chain.retrieved },
  };
}

/** The user's copy of a menu item, if any (an edited copy keeps the stable id). */
export const findAdoptedRestaurant = (foods: Food[], itemId: string) =>
  foods.find((f) => f.id === restaurantFoodId(itemId) || f.restaurant?.item === itemId);

/** Foods with the menu item present exactly once. An existing copy is never replaced. */
export function adoptRestaurantFood(foods: Food[], itemId: string): { foods: Food[]; food: Food } {
  const existing = findAdoptedRestaurant(foods, itemId);
  if (existing) return { foods, food: existing };
  const item = ITEM_BY_ID.get(itemId);
  if (!item) throw new Error(`Unknown restaurant item ${itemId}`);
  const food = restaurantToFood(item);
  return { foods: [...foods, food], food };
}

/** Restaurant foods are eaten out: they never become recipe ingredients, pantry items or grocery lines. */
export const isRestaurantFood = (f: Food) => f.category === 'restaurant' || !!f.restaurant;

/**
 * Chains whose menus earlier versions bundled. Their published data is no longer distributed, but foods people
 * saved from them stay in their data unchanged, with these display names.
 */
const FORMER_CHAINS: Record<string, string> = { 'chick-fil-a': 'Chick-fil-A', 'five-guys': 'Five Guys' };

/** A restaurant id's display name: a library chain, a formerly bundled chain, or the name an import gave. */
export const chainDisplayName = (chain: string) => CHAIN_BY_ID.get(chain)?.name ?? FORMER_CHAINS[chain] ?? chain;
/** The id for a restaurant name, if it is a library chain or a formerly bundled one (name or alias, any punctuation). */
export function knownChainId(name: string): string | undefined {
  const key = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
  const k = key(name);
  if (!k) return undefined;
  const chain = RESTAURANT_CHAINS.find((c) => [c.name, ...(c.aliases ?? '').split(' ')].some((n) => n && key(n) === k));
  return chain?.id ?? Object.entries(FORMER_CHAINS).find(([, n]) => key(n) === k)?.[0];
}
export const restaurantChainName = (f: Food) => (f.restaurant ? chainDisplayName(f.restaurant.chain) : '');

/** Where a restaurant food's values come from, for one-line display. */
export function restaurantSourceLine(f: Food): string | null {
  if (f.restaurant?.item.startsWith('import:')) {
    const serving = /^1 serving = (.+?)\.(?: Source:|$)/.exec(f.notes ?? '')?.[1];
    return `Imported ${restaurantChainName(f)} data, retrieved ${f.restaurant.retrieved}${serving ? ` · 1 serving = ${serving}` : ''}`;
  }
  const item = f.restaurant && ITEM_BY_ID.get(f.restaurant.item);
  const chain = f.restaurant && CHAIN_BY_ID.get(f.restaurant.chain);
  if (f.restaurant && FORMER_CHAINS[f.restaurant.chain]) {
    const serving = /^1 serving = (.+?)\.(?: Source:|$)/.exec(f.notes ?? '')?.[1];
    return `Saved from ${FORMER_CHAINS[f.restaurant.chain]} published US nutrition, retrieved ${f.restaurant.retrieved}${serving ? ` · 1 serving = ${serving}` : ''}`;
  }
  if (!item || !chain) return null;
  return chain.usda
    ? `USDA lab analysis of ${chain.name} (SR Legacy, FDC ${item.fdcId}) · 1 serving = ${item.serving}`
    : `${chain.name} US nutrition, retrieved ${f.restaurant!.retrieved} · 1 serving = ${item.serving}`;
}
