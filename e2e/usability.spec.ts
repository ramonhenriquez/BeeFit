import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

function seed(page: Page, d: AppData) {
  return page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('u:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('u:seeded', '1'); }
  }, { raw: JSON.stringify(d), key: STORAGE_KEY });
}

test('foods: favorite star on rows, favorites filter, delete inside the editor with undo, Enter in search', async ({ page }) => {
  const d = createDefaultData();
  await seed(page, d);
  await page.goto('/#/foods');
  const search = page.getByRole('searchbox', { name: 'Search foods' });
  await search.fill('crackers');
  await search.press('Enter');
  await expect(search).not.toBeFocused();
  await expect(page).toHaveURL(/#\/foods$/);
  await expect(page.getByRole('button', { name: 'Delete Crackers', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Add Crackers to favorites' }).click();
  await expect(page.getByRole('button', { name: 'Remove Crackers from favorites' })).toHaveAttribute('aria-pressed', 'true');
  await search.fill('');
  await page.getByRole('radio', { name: /Favorites/ }).click();
  await expect(page.locator('.food-row')).toHaveCount(1);
  await search.fill('zzzz');
  await expect(page.getByText('No foods match “zzzz”.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).first().click();

  await page.getByRole('button', { name: 'Edit Crackers', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete Crackers', exact: true }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(async () => (await data(page)).foods.some((f) => f.name === 'Crackers')).toBe(false);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await data(page)).foods.find((f) => f.name === 'Crackers')?.favorite).toBe(true);
});

test('planner: add several meals at once and copy a day without overwriting', async ({ page }) => {
  const d = createDefaultData();
  const [r1, r2, r3] = [...d.recipes].sort((a, b) => a.name.localeCompare(b.name));
  d.week.fri.lunch = [{ id: 'existing', recipeId: r3.id, servings: 1 }];
  await seed(page, d);
  await page.goto('/#/planner');
  await page.getByRole('radio', { name: 'Weekly plan' }).click();

  await page.getByRole('button', { name: 'Add dinner on Wednesday', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('option', { name: new RegExp(r1.name) }).click();
  await dialog.getByRole('option', { name: new RegExp(r2.name) }).click();
  await dialog.getByRole('button', { name: new RegExp(`More servings of ${r2.name}`, 'i') }).click();
  await dialog.getByRole('button', { name: 'Add meals (2)' }).click();
  await expect.poll(async () => (await data(page)).week.wed.dinner.map((m) => [m.recipeId, m.servings]))
    .toEqual([[r1.id, r1.servings], [r2.id, r2.servings + 1]]);

  await page.getByRole('button', { name: 'Copy Wednesday to other days' }).click();
  await dialog.getByRole('checkbox', { name: /Friday/ }).check();
  await expect(dialog.getByRole('note')).toContainText('Friday are kept');
  await dialog.getByRole('button', { name: 'Copy meals' }).click();
  await expect.poll(async () => (await data(page)).week.fri.dinner.length).toBe(2);
  const saved = await data(page);
  expect(saved.week.fri.lunch).toEqual([{ id: 'existing', recipeId: r3.id, servings: 1 }]);
  expect(saved.week.fri.dinner.map((m) => [m.recipeId, m.servings])).toEqual([[r1.id, r1.servings], [r2.id, r2.servings + 1]]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await data(page)).week.fri.dinner.length).toBe(0);
});

test('diary suggests the last serving; groceries hide purchased items and show no "No price" text', async ({ page }) => {
  const d = createDefaultData();
  const food = d.foods.find((f) => f.id === 'bacon')!;
  d.log = [{ id: 'l1', date: '2026-12-31', slot: 'breakfast', kind: 'food', foodId: food.id, name: food.name, quantity: 3, unit: 'slice', nutrition: { kcal: null, protein: null, carbs: null, fat: null, incomplete: true } }] as AppData['log'];
  d.grocery = [
    { id: 'g1', name: 'Broccoli', category: 'vegetables', quantity: 400, unit: 'g', checked: false, source: 'manual' },
    { id: 'g2', name: 'Paper towels', category: 'other', quantity: null, unit: null, checked: true, source: 'manual' },
  ];
  await seed(page, d);
  await page.goto('/#/diary');
  await page.getByRole('button', { name: 'Add lunch' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox', { name: 'Search foods, restaurants and USDA' }).fill('bacon');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Bacon/ }).first().click();
  await expect(dialog.getByRole('button', { name: /^Last time · 3/ })).toBeVisible();
  await expect(dialog.getByLabel('Amount eaten', { exact: true })).toHaveValue('3');

  await page.goto('/#/shopping');
  await expect(page.getByText('No price', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Paper towels')).toBeVisible();
  await page.getByRole('button', { name: 'Hide purchased (1)' }).click();
  await expect(page.getByText('Paper towels')).toHaveCount(0);
  await expect(page.getByText('Broccoli')).toBeVisible();
  await page.getByRole('button', { name: 'Remove Broccoli' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await data(page)).grocery.map((g) => g.id)).toEqual(['g1', 'g2']);
});
