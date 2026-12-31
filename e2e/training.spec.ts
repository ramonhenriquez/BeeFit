import { expect, test, type Page } from '@playwright/test';
import type { AppData } from '../src/types';
import { createDefaultData, STORAGE_KEY } from '../src/lib/storage';

const data = (page: Page): Promise<AppData> => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);

test('create a routine, log a workout in lb, and keep history after routine edits', async ({ page }) => {
  const seed = createDefaultData();
  seed.settings.weightUnit = 'lb';
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('t:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('t:seeded', '1'); }
  }, { raw: JSON.stringify(seed), key: STORAGE_KEY });
  await page.goto('/#/training');

  await page.getByRole('radio', { name: 'Routines' }).click();
  await page.getByRole('button', { name: 'New routine' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Routine name').fill('Push day');
  await dlg.getByRole('combobox', { name: 'Add exercise' }).selectOption({ label: 'Bench press' });
  await dlg.getByLabel('Bench press set 1 target weight (lb)').fill('135');
  await dlg.getByRole('button', { name: 'Save routine' }).click();
  await expect.poll(async () => (await data(page)).routines.length).toBe(1);
  expect((await data(page)).routines[0].exercises[0].sets[0].weight).toBeCloseTo(61.235, 3);

  await page.getByRole('button', { name: 'Start Push day' }).click();
  await expect(page.getByLabel('Bench press set 1 weight')).toHaveValue('135');
  await page.getByLabel('Bench press set 1 reps').fill('8');
  await page.getByLabel('Bench press set 1 notes').fill('smooth');
  await page.getByLabel('Bench press set 1 done').check();
  await page.reload();
  await expect(page.getByLabel('Bench press set 1 done')).toBeChecked();
  await page.getByRole('button', { name: /Finish workout/ }).click();
  await expect.poll(async () => (await data(page)).workouts.length).toBe(1);
  const w = (await data(page)).workouts[0];
  expect(w.exercises).toHaveLength(1);
  expect(w.exercises[0].sets).toEqual([{ reps: 8, weight: expect.closeTo(61.235, 3), notes: 'smooth' }]);
  expect((await data(page)).activeWorkout).toBeNull();

  await page.getByRole('radio', { name: 'Routines' }).click();
  await page.getByRole('button', { name: 'Delete Push day' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect.poll(async () => (await data(page)).routines.length).toBe(0);

  await page.getByRole('radio', { name: 'History' }).click();
  await page.getByText('Push day', { exact: true }).click();
  await expect(page.getByText('8 reps × 135 lb (smooth)')).toBeVisible();
  await page.getByRole('radio', { name: 'kg', exact: true }).click();
  await expect(page.getByText('8 reps × 61.2 kg (smooth)')).toBeVisible();
});
