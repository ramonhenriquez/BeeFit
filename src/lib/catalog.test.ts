import { describe, expect, it } from 'vitest';
import { adoptCatalogFood, CATALOG, CATALOG_DATASETS, catalogId, catalogToFood, foodMatches, recentFoodIds, searchFoods } from './catalog';
import { createDefaultData, parseAppData } from './storage';
import { extraTotals, foodNutrition, recipeNutrition } from './nutrition';
import { CATEGORIES, EXTRA_NUTRIENTS, type Food, type LogEntry, type Recipe } from '../types';

const byId = (id: number) => CATALOG.find((c) => c.fdcId === id)!;

describe('bundled USDA catalog', () => {
  it('is a curated set of about 250 foods with unique FDC ids and dataset versions', () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(240);
    expect(CATALOG.length).toBeLessThanOrEqual(260);
    expect(new Set(CATALOG.map((c) => c.fdcId)).size).toBe(CATALOG.length);
    expect(CATALOG_DATASETS).toEqual({ ff: { name: 'Foundation Foods', version: '2026-10-29' }, sr: { name: 'SR Legacy', version: '2018-04' } });
  });

  it('has core values for every food, and only known non-negative extras (absent = unknown)', () => {
    for (const c of CATALOG) {
      expect(CATEGORIES).toContain(c.category);
      for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) expect(c.n[k], `${c.name} ${k}`).toBeGreaterThanOrEqual(0);
      for (const [k, v] of Object.entries(c.n)) {
        expect(['kcal', 'protein', 'carbs', 'fat', ...EXTRA_NUTRIENTS]).toContain(k);
        expect(typeof v === 'number' && v >= 0).toBe(true);
      }
    }
  });

  it('keeps USDA values as published (spot checks)', () => {
    expect(byId(171413).n).toMatchObject({ kcal: 884, fat: 100 }); // Oil, olive, salad or cooking (SR Legacy)
    expect(byId(173410).n).toMatchObject({ kcal: 717, fat: 81.1, sodium: 643 }); // Butter, salted (SR Legacy)
    expect(byId(2646170).n).toMatchObject({ kcal: 106, protein: 22.5 }); // Chicken breast, raw (Foundation)
    expect('fiber' in byId(2646170).n).toBe(false); // not reported: unknown, not 0
  });

  it('labels raw foods and names the cooking method for cooked foods', () => {
    for (const c of CATALOG.filter((x) => x.state === 'cooked')) expect(c.name).toMatch(/cooked|roasted|boiled|baked|broiled|fried|scrambled|pan-|prepared/i);
    expect(catalogToFood(byId(2646170)).name).toBe('Chicken breast, skinless (raw)');
  });
});

describe('adding catalog foods', () => {
  it('creates a valid v3 food that round-trips through backups', () => {
    const data = createDefaultData();
    const { foods, food } = adoptCatalogFood(data.foods, 174370);
    expect(food).toMatchObject({ id: 'usda-174370', source: { dataset: 'sr_legacy', fdcId: 174370, version: '2018-04' }, defaultUnit: 'g' });
    const parsed = parseAppData(JSON.parse(JSON.stringify({ ...data, foods })));
    expect(parsed.foods.find((f) => f.id === 'usda-174370')).toEqual(food);
  });

  it('every catalog food is a valid stored food', () => {
    const data = { ...createDefaultData(), foods: CATALOG.map(catalogToFood) };
    expect(parseAppData(JSON.parse(JSON.stringify(data))).foods).toHaveLength(CATALOG.length);
  });

  it('never duplicates or overwrites an existing copy, even an edited one', () => {
    const edited: Food = { ...catalogToFood(byId(173410)), name: 'My butter', source: undefined, custom: true };
    const once = adoptCatalogFood([edited], 173410);
    expect(once.foods).toHaveLength(1);
    expect(once.food).toBe(edited);
  });

  it('rejects v3-only fields in older backups', () => {
    const data = { ...createDefaultData(), version: 2 } as Record<string, unknown>;
    data.foods = [catalogToFood(byId(173410))];
    expect(() => parseAppData(data)).toThrow(/not supported/);
  });
});

describe('search and recents', () => {
  it('finds every catalog food by its name, whether or not it is linked to a starter food', () => {
    const foods = createDefaultData().foods;
    for (const c of CATALOG) {
      const found = searchFoods(c.name, foods).some((h) => (h.kind === 'catalog' ? h.item.fdcId : h.kind === 'mine' ? h.food.source?.fdcId : null) === c.fdcId);
      expect(found, c.name).toBe(true);
    }
    const breast = foods.find((f) => f.id === 'chicken-breast')!;
    expect([foodMatches(breast, ''), foodMatches(breast, 'Chicken'), foodMatches(breast, 'chicken skinless raw'), foodMatches(breast, 'thigh')]).toEqual([true, true, true, false]);
    expect(searchFoods('chicken breast skinless', foods)).toContainEqual({ kind: 'mine', food: expect.objectContaining({ id: 'chicken-breast', name: 'Chicken breast' }) });
  });

  it('finds catalog foods and shows an added one only as the user food', () => {
    const hits = searchFoods('chicken breast', []);
    expect(hits[0]).toMatchObject({ kind: 'catalog' });
    const { foods } = adoptCatalogFood([], 2646170);
    const again = searchFoods('chicken breast', foods);
    expect(again.filter((h) => (h.kind === 'mine' ? h.food.id : h.kind === 'catalog' ? catalogId(h.item.fdcId) : h.item.id) === 'usda-2646170')).toHaveLength(1);
    expect(again[0]).toMatchObject({ kind: 'mine' });
  });

  it('lists recently logged foods newest first without repeats', () => {
    const entry = (id: string, date: string, foodId: string) => ({ id, date, slot: 'lunch', kind: 'food', foodId, quantity: 1, unit: 'g', name: foodId,
      nutrition: { kcal: null, protein: null, carbs: null, fat: null, incomplete: false } }) as LogEntry;
    const log = [entry('1', '2026-01-01', 'a'), entry('2', '2026-01-02', 'b'), entry('3', '2026-01-02', 'a'), entry('4', '2025-12-31', 'c')];
    expect(recentFoodIds(log)).toEqual(['a', 'b', 'c']);
  });
});

describe('extra nutrients', () => {
  const oats = catalogToFood(CATALOG.find((c) => c.n.fiber && c.n.sodium !== undefined && c.category === 'grains')!); // any grain with fiber data
  const chicken = catalogToFood(byId(2646170)); // no fiber reported

  it('scales fiber/sugar/sodium into snapshots and leaves unreported ones out', () => {
    const n = foodNutrition(oats, 50, 'g');
    expect(n.extra?.fiber).toBeCloseTo(oats.nutrition!.extra!.fiber! / 2, 1);
    expect(foodNutrition(chicken, 100, 'g').extra?.fiber).toBeUndefined();
  });

  it('keeps a recipe extra only when every ingredient reports it', () => {
    const recipe = { id: 'r', name: 'Bowl', servings: 1, ingredients: [{ foodId: oats.id, quantity: 50, unit: 'g' }, { foodId: chicken.id, quantity: 100, unit: 'g' }] } as unknown as Recipe;
    const n = recipeNutrition(recipe, 1, new Map([[oats.id, oats], [chicken.id, chicken]]));
    expect(n.extra?.fiber).toBeUndefined();
    expect(n.extra?.sodium).toBeCloseTo(oats.nutrition!.extra!.sodium! / 2 + chicken.nutrition!.extra!.sodium!, 0);
  });

  it('marks daily extra totals partial when an entry has no value', () => {
    const e = (extra?: Record<string, number>) => ({ nutrition: { kcal: 1, protein: 1, carbs: 1, fat: 1, incomplete: false, extra } }) as LogEntry;
    const t = extraTotals([e({ fiber: 3 }), e()]);
    expect(t.fiber).toEqual({ total: 3, unknown: 1, partial: true });
  });
});
