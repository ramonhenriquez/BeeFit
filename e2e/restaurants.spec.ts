import { expect, test, type Page } from '@playwright/test';
import type { AppData, Food } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

// A food saved from the Chick-fil-A menu an earlier version bundled, and a diary entry that used it
// (placeholder values: the chain's published data is no longer distributed).
const savedCfa: Food = {
  id: 'rest-cfa-chick-fil-a-chicken-sandwich', name: 'Chick-fil-A Chicken Sandwich', category: 'restaurant', defaultQuantity: 1, defaultUnit: 'serving',
  notes: '1 serving = 183 g.', favorite: true,
  nutrition: { per: 1, unit: 'serving', kcal: 100, protein: 10, carbs: 10, fat: 2 },
  restaurant: { chain: 'chick-fil-a', item: 'cfa-chick-fil-a-chicken-sandwich', retrieved: '2027-01-02' },
};
const seeded = (): AppData => {
  const d = createDefaultData();
  return { ...d, foods: [...d.foods, savedCfa], log: [{ id: 'old', date: '2026-12-31', slot: 'lunch', kind: 'food', foodId: savedCfa.id, name: savedCfa.name, quantity: 0.5, unit: 'serving', nutrition: { kcal: 50, protein: 5, carbs: 5, fat: 1, incomplete: false } }] };
};

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

test('restaurant foods: filter by restaurant, log fractional servings offline, and stay out of recipes and groceries', async ({ page, context }) => {
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('r:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('r:seeded', '1'); }
  }, { raw: JSON.stringify(seeded()), key: STORAGE_KEY });
  await page.goto('/#/foods');
  // Everything below runs from the bundled data: no network is needed.
  await context.setOffline(true);

  // Foods: the Restaurants filter narrows to one restaurant's menu.
  await page.getByRole('radiogroup', { name: 'Filter by category' }).getByRole('radio', { name: 'Restaurants' }).click();
  const chips = page.getByRole('radiogroup', { name: 'Filter by restaurant' });
  await chips.getByRole('radio', { name: 'Burger King' }).click();
  await expect(page.getByRole('heading', { name: /Burger King menu/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add Whopper (Burger King) to my foods' }).click();
  await expect(page.getByRole('button', { name: 'Add Whopper (Burger King) to my foods' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit Whopper (Burger King)', exact: true })).toBeVisible();
  await expect.poll(async () => (await data(page)).foods.filter((f) => f.restaurant?.item === 'burger-king-170728').length).toBe(1);
  let saved = await data(page);

  // The saved Chick-fil-A food is still there, under its own chip, but no Chick-fil-A menu is offered.
  await chips.getByRole('radio', { name: 'Chick-fil-A' }).click();
  await expect(page.getByRole('button', { name: 'Edit Chick-fil-A Chicken Sandwich', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /menu/ })).toHaveCount(0);
  await expect(chips.getByRole('radio', { name: 'Five Guys' })).toHaveCount(0);

  // Each chain's note names its USDA source.
  await page.getByRole('radiogroup', { name: 'Filter by restaurant' }).getByRole('radio', { name: "McDonald's" }).click();
  for (const name of ['Sausage McGriddles', 'Sausage, Egg & Cheese McGriddles', 'Bacon, Egg & Cheese McGriddles']) {
    await expect(page.getByRole('button', { name: `Add ${name} (McDonald's) to my foods` })).toBeVisible();
  }
  await expect(page.getByText("McDonald's: USDA lab analysis (SR Legacy, 2018), not current published values.")).toBeVisible();

  // Diary: search by restaurant and item, log half a serving.
  await page.goto('/#/diary');
  await page.getByRole('button', { name: 'Add lunch' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('mcdonalds big mac');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Big Mac \(McDonald's\)/ }).first().click();
  await expect(dialog.getByText("USDA lab analysis of McDonald's (SR Legacy, FDC 170720) · 1 serving = 1 item 7.6 oz (219 g)")).toBeVisible();
  await dialog.getByRole('group', { name: 'Serving sizes' }).getByRole('button', { name: '½ serving' }).click();
  await expect(dialog.getByTestId('entry-preview')).toContainText(/28[12](\.5)? kcal/);
  await dialog.getByRole('button', { name: 'Add to favorites' }).click();
  await dialog.getByRole('button', { name: 'Add to lunch' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(2);
  saved = await data(page);
  expect(saved.log[1]).toMatchObject({ foodId: 'rest-mcdonalds-170720', quantity: 0.5, unit: 'serving', nutrition: { kcal: 281.5, carbs: 22, extra: { sodium: 503.5 } } });

  // Next time: favorite, recent and the remembered serving are offered; no second copy is added.
  await page.getByRole('button', { name: 'Add dinner' }).click();
  await dialog.getByRole('list', { name: 'Favorites' }).getByRole('button', { name: "Big Mac (McDonald's)" }).click();
  await expect(dialog.getByLabel('Amount eaten', { exact: true })).toHaveValue('1');
  await dialog.getByRole('button', { name: 'Last time · 0.5 serving' }).click();
  await dialog.getByRole('button', { name: 'Add to dinner' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(3);
  saved = await data(page);
  expect(saved.log[2]).toMatchObject({ quantity: 0.5, unit: 'serving' });
  expect(saved.foods.filter((f) => f.id === 'rest-mcdonalds-170720')).toHaveLength(1);

  // The saved Chick-fil-A food still logs from favorites, with its source, saved values and last serving.
  await page.getByRole('button', { name: 'Add snack' }).click();
  await dialog.getByRole('list', { name: 'Favorites' }).getByRole('button', { name: 'Chick-fil-A Chicken Sandwich' }).click();
  await expect(dialog.getByText('Saved from Chick-fil-A published US nutrition, retrieved 2027-01-02 · 1 serving = 183 g')).toBeVisible();
  await dialog.getByRole('button', { name: 'Last time · 0.5 serving' }).click();
  await dialog.getByRole('button', { name: 'Add to snacks' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(4);
  saved = await data(page);
  expect(saved.log[3]).toMatchObject({ foodId: savedCfa.id, quantity: 0.5, nutrition: { kcal: 50 } });
  expect(saved.log[0]).toEqual(seeded().log[0]);
  expect(saved.foods.find((f) => f.id === savedCfa.id)).toEqual(savedCfa);

  // Recipes and the pantry never offer restaurant foods, so they can't reach the grocery list.
  await page.goto('/#/recipes');
  await page.getByRole('button', { name: 'New recipe' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add ingredient', exact: true }).click();
  const options = await page.getByRole('dialog').getByRole('combobox', { name: 'Ingredient 1', exact: true }).locator('option').allTextContents();
  expect(options.length).toBeGreaterThan(50);
  expect(options.some((o) => /Chick-fil-A|McDonald's|Burger King/.test(o))).toBe(false);
  await page.keyboard.press('Escape');
  await page.goto('/#/pantry');
  const pantryOptions = await page.getByRole('combobox', { name: 'Food' }).locator('option').allTextContents();
  expect(pantryOptions.some((o) => /Chick-fil-A|McDonald's|Burger King/.test(o))).toBe(false);
});

test('restaurant import: a CSV adds validated foods that log, favorite and back up like library foods', async ({ page }) => {
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('r:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('r:seeded', '1'); }
  }, { raw: JSON.stringify(createDefaultData()), key: STORAGE_KEY });
  const csv = 'restaurant,item,serving,calories,protein,carbs,fat,source_url,retrieved\n'
    + 'Example Grill,Chicken bowl,1 bowl (510 g),650,45,60,22,https://example.com/n,2027-01-02\n'
    + 'Example Grill,Bad row,1 item,lots,,,,,\n';
  await page.goto('/#/settings');
  const file = { name: 'grill.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) };
  await page.getByLabel('Restaurant food file').setInputFiles(file);
  await page.getByRole('dialog').getByRole('button', { name: 'Add foods' }).click();
  await expect(page.getByRole('list', { name: 'Import notes' })).toContainText('Row 2: calories "lots" is not a number');
  await expect.poll(async () => (await data(page)).foods.filter((f) => f.restaurant?.chain === 'Example Grill').length).toBe(1);

  // Importing the same file again adds nothing.
  await page.getByLabel('Restaurant food file').setInputFiles(file);
  await expect(page.getByRole('list', { name: 'Import notes' })).toContainText('Already in your foods, skipped (1): Chicken bowl (Example Grill)');
  expect((await data(page)).foods.filter((f) => f.restaurant?.chain === 'Example Grill')).toHaveLength(1);

  // It gets its own restaurant chip in Foods.
  await page.goto('/#/foods');
  await page.getByRole('radio', { name: 'Restaurants' }).click();
  await page.getByRole('radiogroup', { name: 'Filter by restaurant' }).getByRole('radio', { name: 'Example Grill' }).click();
  await expect(page.locator('.food-row')).toHaveCount(1);

  // Diary: search, source line, half serving, favorite.
  await page.goto('/#/diary');
  await page.getByRole('button', { name: 'Add lunch' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('example grill bowl');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Chicken bowl \(Example Grill\)/ }).click();
  await expect(dialog.getByText('Imported Example Grill data, retrieved 2027-01-02 · 1 serving = 1 bowl (510 g)')).toBeVisible();
  await dialog.getByRole('group', { name: 'Serving sizes' }).getByRole('button', { name: '½ serving' }).click();
  await dialog.getByRole('button', { name: 'Add to favorites' }).click();
  await dialog.getByRole('button', { name: 'Add to lunch' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(1);
  const saved = await data(page);
  expect(saved.log[0]).toMatchObject({ quantity: 0.5, unit: 'serving', nutrition: { kcal: 325 } });
  expect(saved.foods.find((f) => f.restaurant?.chain === 'Example Grill')).toMatchObject({ favorite: true });
});
