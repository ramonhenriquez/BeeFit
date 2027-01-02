import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';
import { asVersion } from '../src/test/legacy';
import { SEED_FOODS, SEED_RECIPES } from '../src/data/seed';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
function seed(page: Page, d: unknown) {
  return page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('r:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('r:seeded', '1'); }
  }, { raw: JSON.stringify(d), key: STORAGE_KEY });
}

test('recipe library: categories, favorites, nutrition, scaling and duplicating', async ({ page }) => {
  await seed(page, createDefaultData());
  await page.goto('/#/recipes');
  await expect(page.locator('.recipe-card')).toHaveCount(101);
  await expect(page.getByRole('note')).toHaveCount(0); // nothing to offer a new user

  await page.getByRole('radio', { name: 'Breakfast' }).click();
  await expect(page.getByRole('button', { name: 'View Shakshuka' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View Crispy roast potatoes' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'High protein' }).click();
  await expect(page.getByRole('button', { name: 'View Lemon garlic baked cod' })).toBeVisible();
  await page.getByRole('radio', { name: 'All', exact: true }).click();

  await page.getByRole('button', { name: 'Add Shakshuka to favorites' }).click();
  await page.getByRole('radio', { name: /Favorites/ }).click();
  await expect(page.locator('.recipe-card')).toHaveCount(1);
  await expect.poll(async () => (await data(page)).recipes.find((r) => r.id === 'r-shakshuka')?.favorite).toBe(true);

  // Nutrition is calculated from ingredients; scaling changes the amounts, then can be saved.
  await page.getByRole('button', { name: 'View Shakshuka' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('recipe-nutrition')).toContainText(/Per serving: \d+ kcal · \d+ g protein/);
  await dialog.getByRole('button', { name: 'More recipe servings' }).click();
  await dialog.getByRole('button', { name: 'Save as 4 servings' }).click();
  await expect.poll(async () => (await data(page)).recipes.find((r) => r.id === 'r-shakshuka')?.ingredients.find((i) => i.foodId === 'eggs')?.quantity).toBe(8);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await data(page)).recipes.find((r) => r.id === 'r-shakshuka')?.servings).toBe(3);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Duplicate Shakshuka' }).click();
  await expect.poll(async () => (await data(page)).recipes.length).toBe(102);
  const saved = await data(page);
  expect(saved.recipes.find((r) => r.name === 'Shakshuka (copy)')).toMatchObject({ custom: true, servings: 3, tags: ['breakfast', 'main'] });
  expect(saved.recipes.find((r) => r.id === 'r-shakshuka')).toMatchObject({ name: 'Shakshuka', favorite: true });
});

test('existing users: review starter nutrition and add library recipes without losing anything', async ({ page }) => {
  const legacy = { ...(asVersion(createDefaultData(), 3) as unknown as AppData), foods: structuredClone(SEED_FOODS), recipes: structuredClone(SEED_RECIPES) };
  delete (legacy as Partial<AppData>).removedStarters;
  legacy.recipes[0] = { ...legacy.recipes[0], name: 'My chicken and rice' };
  legacy.log = [{ id: 'l1', date: '2026-12-31', slot: 'breakfast', kind: 'food', foodId: 'eggs', name: 'Eggs', quantity: 2, unit: 'piece', nutrition: { kcal: null, protein: null, carbs: null, fat: null, incomplete: false } }];
  await seed(page, legacy);

  await page.goto('/#/foods');
  await page.getByRole('note').getByRole('button', { name: 'Review' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Garlic → Garlic, raw');
  await expect(dialog).toContainText('1 clove = 3 g');
  await dialog.getByRole('button', { name: 'Apply to 76 foods' }).click();
  await expect.poll(async () => (await data(page)).foods.find((f) => f.id === 'eggs')?.source?.fdcId).toBe(748967);
  let saved = await data(page);
  expect(saved.version).toBe(6);
  expect(saved.foods).toHaveLength(84);
  expect(saved.foods.find((f) => f.id === 'white-fish')?.nutrition).toBeUndefined(); // unresolved: left for review
  expect(saved.foods.find((f) => f.id === 'milk')).toMatchObject({ name: 'Milk', defaultUnit: 'ml', notes: expect.stringContaining('2% reduced-fat milk') });
  expect(saved.foods.find((f) => f.id === 'carrot')?.notes).toContain('1 piece = 1 medium carrot (61 g, USDA)');
  expect(saved.log).toEqual(legacy.log); // history keeps its snapshot
  await expect(page.getByRole('note')).toHaveCount(0);

  await page.goto('/#/recipes');
  await page.getByRole('note').getByRole('button', { name: 'Add recipes' }).click();
  await expect.poll(async () => (await data(page)).recipes.length).toBe(101);
  saved = await data(page);
  expect(saved.recipes[0].name).toBe('My chicken and rice');
  expect(new Set(saved.foods.map((f) => f.id)).size).toBe(saved.foods.length);

  // A deleted starter recipe is remembered and never offered again.
  await page.getByRole('button', { name: 'Delete Guacamole', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(async () => (await data(page)).removedStarters).toEqual(['r-guacamole']);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Recipes', exact: true })).toBeVisible();
  await expect(page.getByRole('note')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'View Guacamole' })).toHaveCount(0);
});
