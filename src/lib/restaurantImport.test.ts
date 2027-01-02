import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CSV_TEMPLATE, IMPORT_FIELDS, JSON_TEMPLATE, parseCsv, planRestaurantImport } from './restaurantImport';
import { isRestaurantFood, restaurantSourceLine } from './restaurants';
import { parseAppData, createDefaultData } from './storage';
import { searchFoods } from './catalog';
import { aggregateIngredients } from './grocery';

const CSV = `restaurant,item,variant,serving,calories,protein,carbs,fat,sodium_mg,source_url,retrieved
Example Grill,"Bowl, chicken",,1 bowl (510 g),650,45,60,22.5,1200,https://example.com/nutrition,2027-01-02
Example Grill,Chips,large,1 bag,540,<1,,26,,,
Example Grill,Broken,,1 item,lots,,,,,,
,No chain,,1 item,100,,,,,,
Example Grill,"Bowl, chicken",,1 bowl,650,,,,,,`;

describe('restaurant import', () => {
  it('ships empty templates that list every field and import to nothing', () => {
    const file = (n: string) => readFileSync(`docs/templates/${n}`, 'utf8').replace(/\r\n/g, '\n');
    expect(file('restaurant-foods-template.csv')).toBe(CSV_TEMPLATE);
    expect(file('restaurant-foods-template.json')).toBe(JSON_TEMPLATE);
    expect(Object.keys(JSON.parse(JSON_TEMPLATE)[0])).toEqual([...IMPORT_FIELDS]);
    for (const t of [CSV_TEMPLATE, JSON_TEMPLATE]) expect(planRestaurantImport(t, [])).toEqual({ add: [], duplicates: [], errors: [] });
    // Filled in, every canonical field is read.
    const row = 'Cafe,Wrap,large,1 wrap (250 g),500,30,40,20,5,6,7,800,90,https://example.com,2027-01';
    expect(planRestaurantImport(CSV_TEMPLATE + row, []).add[0]).toMatchObject({
      name: 'Wrap, large (Cafe)', restaurant: { retrieved: '2027-01' },
      nutrition: { kcal: 500, protein: 30, carbs: 40, fat: 20, extra: { fiber: 5, sugar: 6, satFat: 7, sodium: 800, cholesterol: 90 } },
    });
  });

  it('parses quoted CSV cells', () => {
    expect(parseCsv('a,b\n"x, ""y""",2\r\n')).toEqual([['a', 'b'], ['x, "y"', '2']]);
  });

  it('validates rows, keeps unknowns unknown and skips duplicates', () => {
    const plan = planRestaurantImport(CSV, []);
    expect(plan.add.map((f) => f.name)).toEqual(['Bowl, chicken (Example Grill)', 'Chips, large (Example Grill)']);
    expect(plan.duplicates).toEqual(['Bowl, chicken (Example Grill)']);
    expect(plan.errors).toEqual(['Row 3: calories "lots" is not a number', 'Row 4: restaurant is missing']);
    const [bowl, chips] = plan.add;
    expect(bowl).toMatchObject({ category: 'restaurant', defaultUnit: 'serving', defaultQuantity: 1,
      nutrition: { per: 1, unit: 'serving', kcal: 650, protein: 45, carbs: 60, fat: 22.5, extra: { sodium: 1200 } },
      restaurant: { chain: 'Example Grill', retrieved: '2027-01-02' } });
    expect(chips.nutrition).toMatchObject({ kcal: 540, protein: null, carbs: null, fat: 26 });
    expect(restaurantSourceLine(bowl)).toBe('Imported Example Grill data, retrieved 2027-01-02 · 1 serving = 1 bowl (510 g)');
    expect(isRestaurantFood(bowl)).toBe(true);
    // Importing the same file again adds nothing.
    expect(planRestaurantImport(CSV, plan.add).add).toEqual([]);
  });

  it('accepts JSON and files items under a library chain when the name matches', () => {
    const plan = planRestaurantImport(JSON.stringify([{ restaurant: 'mcdonalds', item: 'McCrispy', serving: '1 sandwich', calories: 470 }]), []);
    expect(plan.add[0].restaurant?.chain).toBe('mcdonalds');
    expect(planRestaurantImport('restaurant,item,serving,calories\nChick-fil-A,Nuggets,8 count,1', []).add[0].restaurant?.chain).toBe('chick-fil-a');
    expect(plan.add[0].restaurant?.retrieved).toBe('not recorded');
    expect(() => planRestaurantImport('{"nope":1}', [])).toThrow(/list of records/);
    expect(() => planRestaurantImport('name,calories\nx,1', [])).toThrow(/restaurant, item/);
  });

  it('survives a backup round trip, is searchable and stays off grocery lists', () => {
    const { add } = planRestaurantImport(CSV, []);
    const data = { ...createDefaultData(), foods: [...createDefaultData().foods, ...add] };
    const back = parseAppData(JSON.parse(JSON.stringify(data)));
    expect(back.foods.slice(-2)).toEqual(add);
    expect(searchFoods('example grill bowl', back.foods, 5)[0]).toMatchObject({ kind: 'mine', food: { id: add[0].id } });
    const recipe = { ...back.recipes[0], ingredients: [{ id: 'x', foodId: add[0].id, quantity: 1, unit: 'serving' as const }] };
    expect(aggregateIngredients([{ id: 's', recipeId: recipe.id, servings: recipe.servings }], [recipe], back.foods).lines).toEqual([]);
  });
});
