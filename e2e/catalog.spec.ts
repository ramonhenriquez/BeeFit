import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';
import { SEED_FOODS } from '../src/data/seed';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

/** Default data with the starter Butter left unlinked (as a user who hasn't applied USDA values), so the catalog offers "Butter, salted". */
function startData(): AppData {
  const d = createDefaultData();
  return { ...d, foods: d.foods.map((f) => (f.id === 'butter' ? structuredClone(SEED_FOODS.find((s) => s.id === 'butter')!) : f)) };
}

test('USDA catalog: search, serving size, favorites, recents, foods page and recipes without duplicates', async ({ page }) => {
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('c:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('c:seeded', '1'); }
  }, { raw: JSON.stringify(startData()), key: STORAGE_KEY });

  // Diary: search the catalog, pick a USDA serving size, and see the preview before logging.
  await page.goto('/#/diary');
  await page.getByRole('button', { name: 'Add breakfast' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox', { name: 'Search foods and recipes' }).fill('butter salted');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Butter, salted/ }).click();
  await expect(dialog.getByText('USDA SR Legacy 2018-04 · FDC 173410')).toBeVisible();
  await dialog.getByRole('group', { name: 'Serving sizes' }).getByRole('button', { name: /^1 stick · 113 g$/ }).click();
  await expect(dialog.getByTestId('entry-preview')).toContainText('810 kcal');
  await dialog.getByRole('button', { name: 'Add to favorites' }).click();
  await dialog.getByRole('button', { name: 'Add to breakfast' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(1);
  let saved = await data(page);
  expect(saved.version).toBe(6);
  expect(saved.log[0]).toMatchObject({ foodId: 'usda-173410', quantity: 113, unit: 'g', nutrition: { kcal: 810.2, fat: 91.6, extra: { sodium: 726.6 } } });
  expect(saved.foods.filter((f) => f.id === 'usda-173410')).toEqual([expect.objectContaining({ favorite: true, source: { dataset: 'sr_legacy', fdcId: 173410, version: '2018-04' } })]);
  await expect(page.getByTestId('extra-totals')).toContainText('Sodium 726.6 mg');

  // Favorites are offered next time, with the last serving; picking again does not add a second copy.
  await page.getByRole('button', { name: 'Add lunch' }).click();
  await dialog.getByRole('list', { name: 'Favorites' }).getByRole('button', { name: 'Butter, salted' }).click();
  await expect(dialog.getByLabel('Amount eaten', { exact: true })).toHaveValue('113');
  await dialog.getByRole('button', { name: 'Add to lunch' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(2);
  expect((await data(page)).foods.filter((f) => f.source?.fdcId === 173410)).toHaveLength(1);

  // Foods page: USDA results can be added once; the added food leaves the catalog results.
  await page.goto('/#/foods');
  await page.getByRole('searchbox', { name: 'Search foods' }).fill('kale');
  await page.getByRole('button', { name: 'Add Kale (raw) to my foods' }).click();
  await expect(page.getByRole('button', { name: 'Add Kale (raw) to my foods' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit Kale (raw)', exact: true })).toBeVisible();
  // The starter Broccoli is linked to its USDA record, so the catalog never offers a duplicate.
  await page.getByRole('searchbox', { name: 'Search foods' }).fill('broccoli');
  await expect(page.getByRole('button', { name: 'Add Broccoli (raw) to my foods' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit Broccoli', exact: true })).toBeVisible();
  // A linked starter food is also found by its USDA name.
  await page.getByRole('searchbox', { name: 'Search foods' }).fill('chicken breast skinless');
  await expect(page.getByRole('button', { name: 'Edit Chicken breast', exact: true })).toBeVisible();

  // Recipes can use a catalog food straight from the ingredient picker.
  await page.goto('/#/recipes');
  await page.getByRole('button', { name: 'New recipe' }).click();
  await page.getByRole('dialog').getByLabel('Name', { exact: true }).fill('Catalog test');
  await page.getByRole('dialog').getByRole('button', { name: 'Add ingredient', exact: true }).click();
  await page.getByRole('dialog').getByRole('combobox', { name: 'Ingredient 1', exact: true }).selectOption({ label: 'Quinoa, cooked' });
  await page.getByRole('dialog').getByRole('button', { name: 'Create recipe', exact: true }).click();
  await expect.poll(async () => (await data(page)).recipes.some((r) => r.name === 'Catalog test')).toBe(true);
  saved = await data(page);
  const quinoa = saved.foods.find((f) => f.name === 'Quinoa, cooked')!;
  expect(quinoa.id).toMatch(/^usda-\d+$/);
  expect(saved.recipes.find((r) => r.name === 'Catalog test')!.ingredients[0]).toMatchObject({ foodId: quinoa.id, quantity: 100, unit: 'g' });
});
