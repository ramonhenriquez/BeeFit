import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

test('food nutrition editing, diary logging, totals and preserved history', async ({ page }) => {
  const seed = createDefaultData();
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('n:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('n:seeded', '1'); }
  }, { raw: JSON.stringify(seed), key: STORAGE_KEY });
  const food = seed.foods.find((f) => f.defaultUnit === 'g' && !f.nutrition)!;

  await page.goto('/#/foods');
  await page.getByRole('button', { name: `Edit ${food.name}`, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Per amount', { exact: true }).fill('100');
  await dialog.getByRole('combobox', { name: 'Per unit', exact: true }).selectOption('g');
  await dialog.getByLabel('Calories (kcal)').fill('200');
  await dialog.getByLabel('Protein (g)').fill('0');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(async () => (await data(page)).foods.find((f) => f.id === food.id)?.nutrition)
    .toEqual({ per: 100, unit: 'g', kcal: 200, protein: 0, carbs: null, fat: null });

  await page.goto('/#/diary');
  await page.getByRole('button', { name: 'Add lunch' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill(food.name);
  await page.getByRole('dialog').getByRole('list', { name: 'Search results' }).getByRole('button', { name: `${food.name} Built-in`, exact: true }).click();
  await page.getByRole('dialog').getByLabel('Amount eaten').fill('150');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Unit', exact: true }).selectOption('g');
  await page.getByRole('dialog').getByRole('button', { name: 'Add to lunch' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(1);
  const entry = (await data(page)).log[0];
  expect(entry.slot).toBe('lunch');
  expect(entry.nutrition).toEqual({ kcal: 300, protein: 0, carbs: null, fat: null, incomplete: false });
  const totals = page.getByRole('article', { name: 'Daily totals' });
  await expect(totals.locator('[data-nutrient="kcal"]')).toContainText('300 / 2200 kcal');
  await expect(totals.locator('[data-nutrient="carbs"]')).toContainText('1 without data');
  await expect(totals.locator('[data-nutrient="protein"]')).not.toContainText('without data');

  // Planned meals are not consumed meals.
  expect((await data(page)).week.mon.lunch).toEqual([]);

  // Editing the food later leaves the logged values untouched.
  await page.goto('/#/foods');
  await page.getByRole('button', { name: `Edit ${food.name}`, exact: true }).click();
  await page.getByRole('dialog').getByLabel('Calories (kcal)').fill('999');
  await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(async () => (await data(page)).foods.find((f) => f.id === food.id)?.nutrition?.kcal).toBe(999);
  await page.goto('/#/diary'); await page.reload();
  await expect(page.getByText(`${entry.name}`, { exact: true })).toBeVisible();
  expect((await data(page)).log[0].nutrition.kcal).toBe(300);
});
