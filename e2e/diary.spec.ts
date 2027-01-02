import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

// Real-world food logging on an iPhone-sized screen: custom foods (once or saved), fractional and
// multiple servings, catalog restaurant items, unknown nutrition fixed later, and several foods in a row.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

async function custom(page: Page, f: { name: string; serving?: string; servings?: string; kcal?: string; protein?: string; carbs?: string; fat?: string; save?: boolean }) {
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Add custom food' }).click();
  await d.getByLabel('Food name').fill(f.name);
  if (f.serving) await d.getByLabel('Serving (optional)').fill(f.serving);
  if (f.servings) await d.getByLabel('Servings eaten', { exact: true }).fill(f.servings);
  for (const [k, label] of [['kcal', 'Calories (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)']] as const) {
    if (f[k] !== undefined) await d.getByLabel(label).fill(f[k]!);
  }
  if (f.save) await d.getByLabel('Save to my foods for next time').check();
}

test('diary logging: custom foods, servings, restaurant items, unknown nutrition edited later, consecutive adds', async ({ page }) => {
  const start = createDefaultData();
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('d:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('d:seeded', '1'); }
  }, { raw: JSON.stringify(start), key: STORAGE_KEY });
  await page.goto('/#/diary');
  const dialog = page.getByRole('dialog');

  // The meal comes from the button; no meal picker, no recent list, amount controls only after a pick.
  await page.getByRole('button', { name: 'Add snacks' }).click();
  await expect(dialog.getByRole('heading', { name: 'Add to snacks' })).toBeVisible();
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await expect(dialog.getByText('Recent')).toHaveCount(0);
  await expect(dialog.getByLabel('Amount eaten')).toHaveCount(0);

  // 1. A custom Chewy bar, logged once (not added to my foods).
  await custom(page, { name: 'Chewy bar', serving: '1 bar', kcal: '100', protein: '1', carbs: '18', fat: '3' });
  await dialog.getByRole('button', { name: 'Add to snacks' }).click();
  // 7. The sheet stays open for the next food.
  await expect(dialog.getByRole('status')).toContainText('Added Chewy bar (1 bar)');

  // 2. Two Uncrustables, saved for next time.
  await custom(page, { name: 'Uncrustables', serving: '1 sandwich', servings: '2', kcal: '210', protein: '6', carbs: '28', fat: '9', save: true });
  await dialog.getByRole('button', { name: 'Add to snacks' }).click();
  await expect(dialog.getByRole('status')).toContainText('Added Chewy bar (1 bar), Uncrustables (1 sandwich)');
  await dialog.getByRole('button', { name: 'Done' }).click();

  await expect.poll(async () => (await data(page)).log.length).toBe(2);
  let saved = await data(page);
  expect(saved.log[0]).toMatchObject({ slot: 'snack', kind: 'food', quantity: 1, unit: 'serving', name: 'Chewy bar (1 bar)', nutrition: { kcal: 100, protein: 1, carbs: 18, fat: 3 } });
  expect(saved.log[0].kind === 'food' && saved.log[0].foodId.startsWith('once-')).toBe(true);
  expect(saved.foods.some((f) => f.name.startsWith('Chewy bar'))).toBe(false);
  expect(saved.log[1]).toMatchObject({ quantity: 2, unit: 'serving', nutrition: { kcal: 420, protein: 12, carbs: 56, fat: 18 } });
  const uncrustables = saved.foods.find((f) => f.name === 'Uncrustables (1 sandwich)')!;
  expect(uncrustables).toMatchObject({ custom: true, defaultUnit: 'serving', nutrition: { per: 1, unit: 'serving', kcal: 210 } });
  expect(saved.foods.length).toBe(start.foods.length + 1);

  // 3 + 4. A restaurant sushi meal with calories only, and 0.8 of a miso ramen.
  await page.getByRole('button', { name: 'Add dinner' }).click();
  await custom(page, { name: 'Sushi combo', serving: '1 combo', kcal: '650' });
  await dialog.getByRole('button', { name: 'Add to dinner' }).click();
  await custom(page, { name: 'Miso ramen', serving: '1 bowl', kcal: '500', protein: '20', carbs: '60', fat: '18' });
  await dialog.getByRole('group', { name: 'Servings eaten presets' }).getByRole('button', { name: '0.8' }).click();
  await dialog.getByRole('button', { name: 'Add to dinner' }).click();

  // 5. McNuggets and a McGriddles from the bundled catalog (one serving by default, only supported units).
  await dialog.getByRole('searchbox', { name: 'Search foods and recipes' }).fill('mcnuggets');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Chicken McNuggets, 4 pieces/ }).click();
  await expect(dialog.getByLabel('Amount eaten', { exact: true })).toHaveValue('1');
  await expect(dialog.getByTestId('entry-preview')).toContainText('kcal');
  await dialog.getByRole('button', { name: 'Add to dinner' }).click();
  await dialog.getByRole('searchbox', { name: 'Search foods and recipes' }).fill('sausage mcgriddles');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Sausage McGriddles/ }).click();
  await dialog.getByRole('button', { name: 'Add to dinner' }).click();

  // A per-100 g food offers only units its nutrition can be calculated in.
  await dialog.getByRole('searchbox', { name: 'Search foods and recipes' }).fill('bacon');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Bacon/ }).first().click();
  const units = await dialog.getByRole('combobox', { name: 'Unit' }).locator('option').allTextContents();
  expect(units).toEqual(expect.arrayContaining(['g', 'oz', 'slice']));
  expect(units).not.toContain('cup');
  await dialog.getByRole('button', { name: 'Back' }).click();

  // 6. A food with unknown nutrition.
  await custom(page, { name: 'Mystery smoothie' });
  await dialog.getByRole('button', { name: 'Add to dinner' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();

  await expect.poll(async () => (await data(page)).log.length).toBe(7);
  saved = await data(page);
  expect(saved.log[2]).toMatchObject({ name: 'Sushi combo (1 combo)', nutrition: { kcal: 650, protein: null, carbs: null, fat: null } });
  expect(saved.log[3]).toMatchObject({ name: 'Miso ramen (1 bowl)', quantity: 0.8, nutrition: { kcal: 400, protein: 16, carbs: 48, fat: 14.4 } });
  expect(saved.log[4]).toMatchObject({ slot: 'dinner', foodId: expect.stringMatching(/^rest-mcdonalds-/), quantity: 1, unit: 'serving' });
  expect(saved.log[5]).toMatchObject({ foodId: expect.stringMatching(/^rest-mcdonalds-/), name: "Sausage McGriddles (McDonald's)" });
  expect(saved.log[6]).toMatchObject({ name: 'Mystery smoothie', nutrition: { kcal: null, protein: null, carbs: null, fat: null } });

  // Unknown is shown as unknown, never 0, and totals say they are incomplete.
  await expect(page.getByRole('button', { name: 'Edit Mystery smoothie' })).toContainText('No nutrition data');
  await expect(page.getByRole('button', { name: 'Edit Sushi combo (1 combo)' })).toContainText('650 kcal · P — · C — · F —');
  const totals = page.getByRole('article', { name: 'Daily totals' });
  await expect(totals.locator('[data-nutrient="kcal"]')).toContainText('1 without data');
  await expect(totals.locator('[data-nutrient="kcal"]')).toContainText('≥');

  // Fill in the details later: only that entry changes.
  const before = await data(page);
  await page.getByRole('button', { name: 'Edit Mystery smoothie' }).click();
  await expect(dialog.getByText('Nutrition per 1 serving')).toBeVisible();
  await dialog.getByLabel('Calories (kcal)').fill('300');
  await dialog.getByLabel('Protein (g)').fill('10');
  await dialog.getByLabel('Amount (serving)').fill('1.5');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await data(page)).log[6].nutrition).toEqual({ kcal: 450, protein: 15, carbs: null, fat: null, incomplete: false });
  saved = await data(page);
  expect(saved.log.slice(0, 6)).toEqual(before.log.slice(0, 6));
  expect(saved.foods).toEqual(before.foods);
  await expect(totals.locator('[data-nutrient="kcal"]')).not.toContainText('without data');

  // Editing a saved food's entry can also update the food for next time, without touching other entries.
  const before2 = await data(page);
  await page.getByRole('button', { name: 'Edit Uncrustables (1 sandwich)' }).click();
  await dialog.getByText('Nutrition per 1 serving').click();
  await dialog.getByLabel('Calories (kcal)').fill('200');
  await dialog.getByLabel(/Also use these values for Uncrustables/).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await data(page)).log[1].nutrition.kcal).toBe(400);
  saved = await data(page);
  expect(saved.foods.find((f) => f.id === uncrustables.id)?.nutrition).toMatchObject({ per: 1, unit: 'serving', kcal: 200, protein: 6 });
  expect(saved.log.filter((_, i) => i !== 1)).toEqual(before2.log.filter((_, i) => i !== 1));

  // The saved food comes back in search with one serving by default.
  await page.getByRole('button', { name: 'Add breakfast' }).click();
  await dialog.getByRole('searchbox').fill('uncrustables');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Uncrustables/ }).click();
  await expect(dialog.getByLabel('Amount eaten', { exact: true })).toHaveValue('1');
  await expect(dialog.getByTestId('entry-preview')).toContainText('200 kcal');

  // 8. Nothing spills past the iPhone screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);

  // Entries can be deleted from the row or from the editor.
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Remove Chewy bar (1 bar)' }).click();
  await page.getByRole('button', { name: 'Edit Mystery smoothie' }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect.poll(async () => (await data(page)).log.map((e) => e.name)).not.toContain('Mystery smoothie');
  expect((await data(page)).log).toHaveLength(5);
});
