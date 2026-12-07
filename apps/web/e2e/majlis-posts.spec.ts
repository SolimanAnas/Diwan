import { expect, test } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

// A 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('majlis posts: picture, edit, read more', () => {
  test('a thought with a picture can be edited, and long text folds', async ({
    page,
  }, testInfo) => {
    const stamp = Date.now().toString(36);
    await signInWithProfile(
      page,
      uniqueEmail(`img-${testInfo.project.name}`),
      `i${testInfo.project.name.slice(0, 1)}_${stamp}`,
      'كاتب الصور',
    );

    await page.goto('/compose?kind=thought');
    const long = Array.from({ length: 12 }, (_, i) => `سطر طويل رقم ${i + 1} من الخاطرة`).join(
      '\n',
    );
    await page.getByLabel('خاطرتك').fill(long);
    await page.locator('input[type="file"]').setInputFiles({
      name: 'a.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(page.getByAltText('الصورة المرفقة')).toBeVisible();
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);

    await page.goto('/feed?tab=mine');
    const card = page.locator('article').first();
    await expect(card.getByAltText('صورة مرفقة بالمنشور')).toBeVisible();
    await expect(card.getByRole('button', { name: 'قراءة المزيد…' })).toBeVisible();
    await card.getByRole('button', { name: 'قراءة المزيد…' }).click();
    await expect(card.getByText('سطر طويل رقم 12')).toBeVisible();

    await card.getByRole('button', { name: 'خيارات أخرى' }).click();
    await page.getByRole('menuitem', { name: 'عدّل المنشور' }).click();
    await page.getByRole('dialog').getByRole('textbox').first().fill('خاطرة بعد التعديل');
    await page.getByRole('dialog').getByRole('button', { name: 'احفظ' }).click();
    await expect(page.getByText('خاطرة بعد التعديل')).toBeVisible();
    await expect(page.getByText('معدَّل')).toBeVisible();
  });
});
