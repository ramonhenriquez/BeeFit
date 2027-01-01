import { expect, test } from '@playwright/test';

test('five tabs, old routes still open, new users start in dark mode', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('button')).toHaveText(['Today', 'Nutrition', 'Train', 'Progress', 'More']);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();

  for (const [route, tab, heading] of [
    ['diary', 'Nutrition', 'Food diary'], ['planner', 'Nutrition', 'Meal planner'], ['recipes', 'Nutrition', 'Recipes'], ['foods', 'Nutrition', 'Foods'],
    ['training', 'Train', 'Training'], ['progress', 'Progress', 'Progress'],
    ['shopping', 'More', 'Shopping list'], ['pantry', 'More', 'Pantry'], ['settings', 'More', 'Settings'],
  ] as const) {
    await page.goto(`/#/${route}`);
    await expect(nav.getByRole('button', { name: tab, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(heading);
  }

  await nav.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: /Pantry/ }).click();
  await expect(page).toHaveURL(/#\/pantry$/);
});
