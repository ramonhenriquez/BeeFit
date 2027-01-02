import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

test('body weight add/edit/delete with trend, and exercise progress from history', async ({ page }) => {
  const seed = createDefaultData();
  seed.settings.weightUnit = 'lb';
  seed.body = [{ id: 'b1', date: '2026-11-01', weight: 85 }, { id: 'b2', date: '2026-11-20', weight: 84 }];
  seed.workouts = [
    { id: 'w1', date: '2026-12-01', name: 'Push', exercises: [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 8, weight: 60 }] }] },
    { id: 'w2', date: '2026-12-08', name: 'Push', exercises: [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 5, weight: 70 }, { reps: 6, weight: 65 }] }] },
  ];
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('p:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('p:seeded', '1'); }
  }, { raw: JSON.stringify(seed), key: STORAGE_KEY });
  await page.goto('/#/progress');

  const body = page.getByRole('article', { name: 'Body weight' });
  await body.getByLabel('Date').fill('2026-12-01');
  await body.getByLabel('Weight (lb)').fill('183');
  await body.getByRole('button', { name: 'Add measurement' }).click();
  await expect(body.getByTestId('body-latest')).toHaveText('183 lb');
  await expect(body.getByRole('img', { name: /Body weight: from 187.4 lb/ })).toBeVisible();

  await body.getByRole('button', { name: 'Edit 2026-12-01 measurement' }).click();
  await body.getByLabel('Weight (lb)').fill('182');
  await body.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(async () => (await data(page)).body.length).toBe(3);
  expect((await data(page)).body[2].weight).toBeCloseTo(82.554, 3);

  await body.getByRole('button', { name: 'Delete 2026-11-01 measurement' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect.poll(async () => (await data(page)).body.map((b) => b.id)).toEqual(['b2', expect.any(String)]);

  const ex = page.getByRole('article', { name: 'Exercise progress' });
  await expect(ex.getByTestId('exercise-best')).toHaveText('154.3 lb × 5');
  await expect(ex.getByText('5 × 154.3 lb, 6 × 143.3 lb', { exact: false })).toBeVisible();
  await page.screenshot({ path: 'test-results/progress.png', fullPage: true });
  expect((await data(page)).workouts).toEqual(seed.workouts);
});
