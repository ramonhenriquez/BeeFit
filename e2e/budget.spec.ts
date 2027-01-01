import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

test('food prices estimate list cost, missing prices are flagged, overrides and budget apply', async ({ page }) => {
  const seed = createDefaultData();
  const [a, b] = seed.foods.filter((f) => f.defaultUnit === 'g');
  seed.foods = seed.foods.map((f) => (f.id === a.id ? { ...f, price: { amount: 10, per: 1, unit: 'kg' } } : f));
  seed.grocery = [
    { id: 'ga', foodId: a.id, name: a.name, category: a.category, quantity: 500, unit: 'g', checked: false, source: 'generated' },
    { id: 'gb', foodId: b.id, name: b.name, category: b.category, quantity: 200, unit: 'g', checked: false, source: 'generated' },
  ];
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('b:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('b:seeded', '1'); }
  }, { raw: JSON.stringify(seed), key: STORAGE_KEY });
  await page.goto('/#/shopping');

  await expect(page.getByTestId('cost-total')).toHaveText('≥ $5.00');
  await expect(page.getByText('1 item without a price, not included')).toBeVisible();
  await expect(page.getByTestId('budget-left')).toHaveText('Not set');

  await page.getByLabel(`Price of ${b.name}`).fill('3');
  await expect(page.getByTestId('cost-total')).toHaveText('$8.00');
  await page.getByLabel('Weekly budget').fill('6');
  await expect(page.getByTestId('budget-left')).toHaveText('$2.00 over');
  await expect.poll(async () => (await data(page)).goals.weeklyBudget).toBe(6);

  await page.getByLabel(`Price of ${b.name}`).fill('');
  await expect(page.getByTestId('cost-total')).toHaveText('≥ $5.00');
  await expect.poll(async () => (await data(page)).grocery.find((g) => g.id === 'gb')).not.toHaveProperty('price');
});
