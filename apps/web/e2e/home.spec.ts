import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

test.describe('home', () => {
  test('is an Arabic, right-to-left document showing a verified verse with its provenance', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('region', { name: 'إحصاءات مختارات الديوان' })).toContainText(
      'أبيات مختارة',
    );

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
    await page.goto('/compose');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fcompose/u);
    await expect(page.getByRole('heading', { name: 'الدخول إلى المجلس' })).toBeVisible();
    await page.goto('/duels/join/guest-check');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fduels%2Fjoin%2Fguest-check$/u);
  });

  test('a guest can continue without signing in, open settings and change the theme', async ({
    page,
  }) => {
    await page.goto('/sign-in');
    const entry = page.getByTestId('guest-entry');
    await expect(entry).toContainText('السجال مع الآخرين فتحتاج إلى حساب');
    await entry.getByRole('link', { name: 'تابِع زائرًا' }).click();
    await expect(page).toHaveURL(/\/$/u);

    // Settings opens for a guest: device settings, no account sections, a way in.
    await page.goto('/settings');
    await expect(page).toHaveURL(/\/settings$/u);
    await expect(page.getByTestId('guest-settings')).toBeVisible();
    await expect(page.getByRole('link', { name: 'ادخل أو أنشئ حسابًا' })).toHaveAttribute(
      'href',
      '/sign-in?next=%2Fsettings',
    );
    await expect(page.getByRole('button', { name: 'الخروج من هذا الجهاز' })).toHaveCount(0);
    await expect(page.locator('#settings-profile')).toHaveCount(0);
    await page.getByText('داكن', { exact: true }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // The majlis is open to read; acting in it asks for an account.
    await page.goto('/');
    await page.getByRole('link', { name: /انشر وألقِ/u }).click();
    await expect(page).toHaveURL(/\/feed$/u);
    await expectNoHorizontalOverflow(page);
  });

  test('unknown profiles return a 404 page', async ({ page }) => {
    const response = await page.goto('/u/no_such_reader');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'ضاعَ الشطرُ وبقيَ الصدى' })).toBeVisible();
  });
});
