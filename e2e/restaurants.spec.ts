import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

test('restaurant foods: filter by restaurant, log fractional servings offline, and stay out of recipes and groceries', async ({ page, context }) => {
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('r:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('r:seeded', '1'); }
  }, { raw: JSON.stringify(createDefaultData()), key: STORAGE_KEY });
  await page.goto('/#/foods');
  // Everything below runs from the bundled data: no network is needed.
  await context.setOffline(true);

  // Foods: the Restaurants filter narrows to one restaurant's menu.
  await page.getByRole('radiogroup', { name: 'Filter by category' }).getByRole('radio', { name: 'Restaurants' }).click();
  await expect(page.getByText('Choose a restaurant above')).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Filter by restaurant' }).getByRole('radio', { name: 'Five Guys' }).click();
  await expect(page.getByRole('heading', { name: /Five Guys menu/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add Little Five Guys Style fries to my foods' }).click();
  await expect(page.getByRole('button', { name: 'Add Little Five Guys Style fries to my foods' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit Little Five Guys Style fries', exact: true })).toBeVisible();
  await expect.poll(async () => (await data(page)).foods.filter((f) => f.restaurant?.item === 'fg-little-five-guys-style-fries').length).toBe(1);
  let saved = await data(page);

  // USDA-sourced chains are listed the same way, labelled with their source.
  await page.getByRole('radiogroup', { name: 'Filter by restaurant' }).getByRole('radio', { name: "McDonald's" }).click();
  for (const name of ['Sausage McGriddles', 'Sausage, Egg & Cheese McGriddles', 'Bacon, Egg & Cheese McGriddles']) {
    await expect(page.getByRole('button', { name: `Add ${name} (McDonald's) to my foods` })).toBeVisible();
  }
  await expect(page.getByText("McDonald's: USDA lab analysis (SR Legacy, 2018), not current published values.")).toBeVisible();

  // Diary: search by restaurant and item, log half a serving.
  await page.goto('/#/diary');
  await page.getByRole('button', { name: 'Add lunch' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill('chick-fil-a chicken sandwich');
  await dialog.getByRole('list', { name: 'Search results' }).getByRole('button', { name: /^Chick-fil-A Chicken Sandwich/ }).click();
  await expect(dialog.getByText(/Chick-fil-A US nutrition, retrieved \d{4}-\d{2}-\d{2} · 1 serving = 183 g/)).toBeVisible();
  await dialog.getByRole('group', { name: 'Serving sizes' }).getByRole('button', { name: '½ serving' }).click();
  await expect(dialog.getByTestId('entry-preview')).toContainText('210 kcal');
  await dialog.getByRole('button', { name: 'Add to favorites' }).click();
  await dialog.getByRole('button', { name: 'Add to diary' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(1);
  saved = await data(page);
  expect(saved.log[0]).toMatchObject({ foodId: 'rest-cfa-chick-fil-a-chicken-sandwich', quantity: 0.5, unit: 'serving', nutrition: { kcal: 210, protein: 14.5, extra: { sodium: 735 } } });

  // Next time: favorite, recent and the remembered serving are offered; no second copy is added.
  await page.getByRole('button', { name: 'Add dinner' }).click();
  await dialog.getByRole('group', { name: 'Favorites' }).getByRole('button', { name: 'Chick-fil-A Chicken Sandwich' }).click();
  await expect(dialog.getByRole('button', { name: 'Last time · 0.5 serving' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Add to diary' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(2);
  saved = await data(page);
  expect(saved.log[1]).toMatchObject({ quantity: 0.5, unit: 'serving' });
  expect(saved.foods.filter((f) => f.id === 'rest-cfa-chick-fil-a-chicken-sandwich')).toHaveLength(1);

  // Recipes and the pantry never offer restaurant foods, so they can't reach the grocery list.
  await page.goto('/#/recipes');
  await page.getByRole('button', { name: 'New recipe' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add ingredient', exact: true }).click();
  const options = await page.getByRole('dialog').getByRole('combobox', { name: 'Ingredient 1', exact: true }).locator('option').allTextContents();
  expect(options.length).toBeGreaterThan(50);
  expect(options.some((o) => /Chick-fil-A|Five Guys/.test(o))).toBe(false);
  await page.keyboard.press('Escape');
  await page.goto('/#/pantry');
  const pantryOptions = await page.getByRole('combobox', { name: 'Food' }).locator('option').allTextContents();
  expect(pantryOptions.some((o) => /Chick-fil-A|Five Guys/.test(o))).toBe(false);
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
  await dialog.getByRole('button', { name: 'Add to diary' }).click();
  await expect.poll(async () => (await data(page)).log.length).toBe(1);
  const saved = await data(page);
  expect(saved.log[0]).toMatchObject({ quantity: 0.5, unit: 'serving', nutrition: { kcal: 325 } });
  expect(saved.foods.find((f) => f.restaurant?.chain === 'Example Grill')).toMatchObject({ favorite: true });
});
