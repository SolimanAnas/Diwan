import { expect, test } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

test.describe('themes', () => {
  test('a first visit is Warm, and the choice is kept across pages and reloads', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'warm');
    await signInWithProfile(
      page,
      uniqueEmail(`theme-${testInfo.project.name}`),
      `th${testInfo.project.name.slice(0, 1)}${Date.now().toString(36)}`,
      'قارئ السمات',
    );

    await page.goto('/settings');
    await page.getByText('فاتح', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.goto('/library');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.goto('/settings');
    await page.getByText('داكن', { exact: true }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByText('دافئ', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'warm');
  });

  test('«حسب الجهاز» follows the device: Warm when light, Dark when dark', async ({ browser }) => {
    for (const [scheme, expected] of [
      ['light', 'warm'],
      ['dark', 'dark'],
    ] as const) {
      const context = await browser.newContext({ colorScheme: scheme });
      await context.addInitScript(() => localStorage.setItem('appearance.theme', 'system'));
      const page = await context.newPage();
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', expected);
      await context.close();
    }
  });
});
