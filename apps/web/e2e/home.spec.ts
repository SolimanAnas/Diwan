import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

test.describe('home', () => {
  test('is an Arabic, right-to-left document showing a verified verse with its provenance', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    const figure = page.locator('figure');
    await expect(figure.locator('.verse-sadr')).not.toBeEmpty();
    await expect(figure.locator('.verse-ajuz')).not.toBeEmpty();
    // The verse carries its poet; the full provenance lives in the panel below it.
    await expect(figure.locator('figcaption p').first()).not.toBeEmpty();

    await page.getByText('عن هذا البيت ومصدره').click();
    const details = page.locator('details', { hasText: 'عن هذا البيت ومصدره' });
    await expect(details.locator('dt', { hasText: 'المرجع' })).toBeVisible();
    const reference = details.getByRole('link', { name: /ويكي|ويكيبيديا/u });
    if ((await reference.count()) > 0) {
      await expect(reference).toHaveAttribute('href', /^https:\/\//u);
    }
    await expect(page.getByText('ملك عام')).toBeVisible();

    await expectNoHorizontalOverflow(page);
  });

  test('"بيت آخر" shows a different verse', async ({ page }) => {
    await page.goto('/');
    const sadr = page.locator('figure .verse-sadr');
    const before = await sadr.textContent();
    await page.getByRole('button', { name: 'بيت آخر' }).click();
    await expect(sadr).not.toHaveText(before ?? '');
    await expect(page.getByRole('button', { name: 'بيت آخر' })).toBeEnabled();
  });

  test('explains the trust labels', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'منهج التوثيق' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'كيف نوثّق الشعر' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('protected pages send visitors to sign in and back', async ({ page }) => {
    await page.goto('/settings');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings$/u);
    await expect(page.getByRole('heading', { name: 'الدخول إلى المجلس' })).toBeVisible();
  });

  test('unknown profiles return a 404 page', async ({ page }) => {
    const response = await page.goto('/u/no_such_reader');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'ضاعَ الشطرُ وبقيَ الصدى' })).toBeVisible();
  });
});
