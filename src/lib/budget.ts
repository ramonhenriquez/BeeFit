import type { Food, GroceryItem } from '../types';
import { areCompatible, convert } from './units';

// ---------------------------------------------------------------------------
// Grocery cost estimates. Unknown prices are null and never summed as 0.
// Works only on shopping-list quantities; nutrition and pantry are untouched.
// ---------------------------------------------------------------------------

export type CostSource = 'manual' | 'estimate' | 'missing';
export type MissingReason = 'no-price' | 'no-quantity' | 'unit-mismatch';
export interface ItemCost { cost: number | null; source: CostSource; reason?: MissingReason }

const cents = (n: number) => Math.round(n * 100) / 100;

export function itemCost(item: GroceryItem, food: Food | undefined): ItemCost {
  if (item.price !== undefined) return { cost: item.price, source: 'manual' };
  const p = food?.price;
  if (!p) return { cost: null, source: 'missing', reason: 'no-price' };
  if (item.quantity === null || item.unit === null) return { cost: null, source: 'missing', reason: 'no-quantity' };
  if (!areCompatible(item.unit, p.unit)) return { cost: null, source: 'missing', reason: 'unit-mismatch' };
  return { cost: cents((convert(item.quantity, item.unit, p.unit) / p.per) * p.amount), source: 'estimate' };
}

export interface ListCost {
  /** Sum of known costs. */
  total: number;
  /** Items with no known cost. */
  missing: number;
  /** total is a lower bound. */
  partial: boolean;
}

export function listCost(items: GroceryItem[], foodById: Map<string, Food>): ListCost {
  let total = 0; let missing = 0;
  for (const i of items) {
    const c = itemCost(i, i.foodId ? foodById.get(i.foodId) : undefined);
    if (c.cost === null) missing++; else total += c.cost;
  }
  return { total: cents(total), missing, partial: missing > 0 };
}

/** Budget left (negative = over). null when no budget is set. */
export function budgetLeft(cost: ListCost, budget: number | null): number | null {
  return budget === null ? null : cents(budget - cost.total);
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export const MISSING_LABELS: Record<MissingReason, string> = {
  'no-price': 'No price',
  'no-quantity': 'No quantity to price',
  'unit-mismatch': 'Price unit doesn’t match',
};
