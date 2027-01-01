import type { Day, MealSelection, Slot, WeekPlan } from '../types';
import { DAYS, SLOTS } from '../types';
import { uid } from './id';

export function mapWeek(week: WeekPlan, fn: (list: MealSelection[], day: Day, slot: Slot) => MealSelection[]): WeekPlan {
  const out = {} as WeekPlan;
  for (const d of DAYS) {
    out[d] = {} as WeekPlan[Day];
    for (const s of SLOTS) out[d][s] = fn(week[d][s], d, s);
  }
  return out;
}

/** Copy every meal of one day onto other days, keeping servings and meal slots. Meals already planned there are kept; copies get new ids. */
export function copyDay(week: WeekPlan, from: Day, to: Day[]): WeekPlan {
  return mapWeek(week, (list, d, s) => (to.includes(d) && d !== from ? [...list, ...week[from][s].map((m) => ({ ...m, id: uid() }))] : list));
}
