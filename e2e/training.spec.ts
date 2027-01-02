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
  await dlg.getByRole('button', { name: 'Add exercises' }).click();
  const picker = page.getByRole('dialog', { name: 'Add exercises to the routine' });
  await picker.getByRole('checkbox', { name: 'Bench press', exact: true }).check();
  await picker.getByRole('button', { name: 'Add 1 exercise' }).click();
  await dlg.getByLabel('Bench press set 1 target weight (lb)').fill('135');
  await dlg.getByRole('button', { name: 'Remove Bench press set 3' }).click();
  await dlg.getByRole('button', { name: 'Remove Bench press set 2' }).click();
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
  await expect(page.getByText('8 × 135 lb (smooth)')).toBeVisible();
  await page.getByRole('radio', { name: 'kg', exact: true }).click();
  await expect(page.getByText('8 × 61.2 kg (smooth)')).toBeVisible();
});

test('templates, multi-select, last time, rest timer, timed and cardio sets, reordering, history edits and progress, offline', async ({ page, context }) => {
  const seed = createDefaultData();
  seed.workouts = [{ id: 'old', date: '2026-12-30', name: 'Earlier', exercises: [{ name: 'Bench press', exerciseId: 'x-bench', sets: [{ reps: 8, weight: 60 }, { reps: 6, weight: 65 }] }] }];
  await page.addInitScript(({ raw, key }) => {
    if (!sessionStorage.getItem('t:seeded')) { localStorage.setItem(key, raw); sessionStorage.setItem('t:seeded', '1'); }
  }, { raw: JSON.stringify(seed), key: STORAGE_KEY });
  await page.goto('/#/training');
  await context.setOffline(true);

  // Exercise library: search, filter, details.
  await page.getByRole('radio', { name: 'Exercises' }).click();
  await expect(page.getByText(/^1\d\d of 1\d\d exercises$/)).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Filter by muscle group' }).getByRole('radio', { name: 'Core' }).click();
  await page.getByRole('combobox', { name: 'Filter by equipment' }).selectOption('cable');
  await expect(page.getByRole('list', { name: 'Exercise library' }).getByRole('listitem')).toHaveCount(3);
  await page.getByRole('searchbox', { name: 'Search exercises' }).fill('pallof');
  await page.getByText('Pallof press', { exact: true }).click();
  await expect(page.getByText(/resist the pull to rotate/)).toBeVisible();
  await expect(page.getByText('Obliques, Abs', { exact: true })).toBeVisible();

  // Quick-start a template day; previous performance and suggested weights appear.
  await page.getByRole('radio', { name: 'Workout', exact: true }).click();
  await page.getByText('Full Body', { exact: true }).click();
  await page.getByRole('button', { name: 'Start Full Body A' }).click();
  await expect(page.getByRole('group', { name: 'Bench press' }).getByTestId('last-time')).toHaveText('Last time (2026-12-30): 8 × 60 kg, 6 × 65 kg');
  await expect(page.getByRole('group', { name: 'Bench press' }).getByText('Target 3 × 5–8')).toBeVisible();
  await expect(page.getByLabel('Bench press set 1 weight')).toHaveValue('60');
  await expect(page.getByLabel('Bench press set 2 weight')).toHaveValue('65');

  // Rest timer starts when a set is ticked.
  await page.getByLabel('Bench press set 1 done').check();
  await expect(page.getByRole('timer', { name: 'Rest time left' })).toContainText(/1:(2|3)\d/);
  await page.getByRole('button', { name: 'Skip rest' }).click();
  await expect(page.getByRole('timer')).toHaveCount(0);

  // Timed plank: seconds.
  await page.getByLabel('Plank set 1 seconds').fill('50');
  await page.getByLabel('Plank set 1 done').check();

  // Add two exercises at once, including cardio; reorder; remove one.
  await page.getByRole('button', { name: 'Add exercises' }).click();
  const picker = page.getByRole('dialog', { name: 'Add exercises to this workout' });
  await picker.getByRole('searchbox', { name: 'Search exercises' }).fill('treadmill');
  await picker.getByRole('checkbox', { name: 'Treadmill' }).check();
  await picker.getByRole('searchbox', { name: 'Search exercises' }).fill('face pull');
  await picker.getByRole('checkbox', { name: 'Face pull' }).check();
  await picker.getByRole('button', { name: 'Add 2 exercises' }).click();
  await page.getByLabel('Treadmill set 1 minutes').fill('25');
  await page.getByLabel('Treadmill set 1 distance (km)').fill('4.2');
  await page.getByLabel('Treadmill set 1 done').check();
  await page.getByRole('button', { name: 'Move Treadmill up' }).click();
  await page.getByRole('button', { name: 'Remove Face pull', exact: true }).click();
  const order = async () => (await data(page)).activeWorkout!.exercises.map((e) => e.name);
  await expect.poll(order).toEqual(['Back squat', 'Bench press', 'Barbell row', 'Lateral raise', 'Treadmill', 'Plank']);

  // Survives a reload (the test server has no service worker, so reconnect for the reload itself).
  await context.setOffline(false);
  await page.reload();
  await context.setOffline(true);
  await expect(page.getByLabel('Treadmill set 1 done')).toBeChecked();
  await page.getByRole('button', { name: /Finish workout \(3 sets done\)/ }).click();
  await expect.poll(async () => (await data(page)).workouts.length).toBe(2);
  const done = (await data(page)).workouts[0];
  expect(done.exercises).toEqual([
    { name: 'Bench press', exerciseId: 'x-bench', measure: 'weight', sets: [{ reps: 5, weight: 60 }] },
    { name: 'Treadmill', exerciseId: 'x-treadmill', measure: 'cardio', sets: [{ reps: 0, weight: 0, seconds: 1500, distance: 4.2 }] },
    { name: 'Plank', exerciseId: 'x-plank', measure: 'time', sets: [{ reps: 0, weight: 0, seconds: 50 }] },
  ]);

  // History stays as saved unless explicitly edited.
  await page.getByRole('radio', { name: 'History' }).click();
  await page.getByText('Full Body A', { exact: true }).click();
  await expect(page.getByText('25:00 · 4.2 km')).toBeVisible();
  await page.getByRole('button', { name: 'Edit session' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Full Body A' });
  await edit.getByLabel('Bench press set 1 reps').fill('6');
  await edit.getByRole('button', { name: 'Cancel' }).click();
  expect((await data(page)).workouts[0]).toEqual(done);
  await page.getByRole('button', { name: 'Edit session' }).click();
  await edit.getByLabel('Bench press set 1 reps').fill('6');
  await edit.getByRole('button', { name: 'Save session' }).click();
  await expect.poll(async () => (await data(page)).workouts[0].exercises[0].sets[0].reps).toBe(6);
  expect((await data(page)).workouts[1]).toEqual(seed.workouts[0]);

  // Routines: copy a whole program, editable.
  await page.getByRole('radio', { name: 'Routines' }).click();
  await page.getByText('Upper/Lower', { exact: true }).click();
  await page.getByRole('button', { name: 'Add all 4 Upper/Lower workouts to my routines' }).click();
  await expect(page.getByRole('list', { name: 'My routines' }).getByRole('listitem')).toHaveCount(4);
  await page.getByRole('button', { name: 'Edit Upper A' }).click();
  await page.getByRole('dialog').getByLabel('Bench press set 1 target reps').fill('5');
  await page.getByRole('dialog').getByRole('button', { name: 'Save routine' }).click();
  await expect.poll(async () => (await data(page)).routines.find((r) => r.name === 'Upper A')!.exercises[0].sets[0]).toEqual({ reps: 5, repsMax: 8 });

  // Progress: records, frequency and muscle groups.
  await page.goto('/#/progress');
  const records = page.getByRole('article', { name: 'Personal records' });
  await expect(records.getByRole('row', { name: /Bench press 65 kg × 6 2026-12-30/ })).toBeVisible();
  await expect(records.getByRole('row', { name: /Treadmill 4\.2 km/ })).toBeVisible();
  await expect(page.getByTestId('exercise-best')).toBeVisible();
  const freq = page.getByRole('article', { name: 'Training frequency' });
  await expect(freq.getByRole('table', { name: 'Muscle groups trained in the last 30 days' })).toContainText('Chest');
  await expect(freq.getByRole('table', { name: 'Muscle groups trained in the last 30 days' })).toContainText('Cardio');
});
