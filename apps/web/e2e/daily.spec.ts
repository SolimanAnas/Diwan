import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

test.describe('daily & accessibility', () => {
  test('renders بيت اليوم and أكمل البيت cleanly in RTL without horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/daily');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    await expect(page.getByRole('heading', { level: 1, name: 'الورد اليومي' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'بيت اليوم' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'أكمل البيت' })).toBeVisible();

    const options = page.getByRole('group', { name: 'خيارات إكمال البيت' }).getByRole('button');
    await expect(options).toHaveCount(4);
    await options.first().click();

    await expect(page.getByRole('button', { name: 'تحدٍّ آخر (تدريب)' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('has accessible skip link and main landmark', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('main')).toBeVisible();
    const skip = page.getByRole('link', { name: 'تخطَّ إلى المحتوى' });
    await expect(skip).toHaveAttribute('href', '#content');
    await expectNoHorizontalOverflow(page);
  });
});
