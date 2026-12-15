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
    await expect(card.getByRole('button', { name: 'عرض المزيد' })).toBeVisible();
    await card.getByRole('button', { name: 'عرض المزيد' }).click();
    await expect(card.getByText('سطر طويل رقم 12')).toBeVisible();

    await card.getByRole('button', { name: 'خيارات أخرى' }).click();
    await page.getByRole('menuitem', { name: 'عدّل المنشور' }).click();
    await page.getByRole('dialog').getByLabel('الخاطرة', { exact: true }).fill('خاطرة بعد التعديل');
    await page.getByRole('dialog').getByRole('button', { name: 'احفظ' }).click();
    await expect(page.getByText('خاطرة بعد التعديل')).toBeVisible();
    await expect(page.getByText('معدَّل')).toBeVisible();
  });

  test('a quoted verse can be edited without carrying over the old attribution', async ({
    page,
  }, testInfo) => {
    const id = Date.now().toString(36);
    await signInWithProfile(
      page,
      uniqueEmail(`quote-${testInfo.project.name}`),
      `q${testInfo.project.name.slice(0, 1)}_${id}`,
      'ناشر الأبيات',
    );

    await page.goto('/compose?kind=verse');
    await page.getByLabel('صدر البيت', { exact: true }).fill('اذا الشعب يوما اراد الحياه');
    await page.getByLabel('عجز البيت', { exact: true }).fill('فلا بد ان يستجيب القدر');
    await expect(page.getByText('موثّق: وجدناه في المكتبة')).toBeVisible();
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\/[0-9a-f-]+$/u);

    const card = page.locator('article').first();
    const source = card.getByRole('link', { name: 'أبو القاسم الشابي' });
    await expect(source).toBeVisible();

    const dialog = page.getByRole('dialog');
    async function edit() {
      await card.getByRole('button', { name: 'خيارات أخرى' }).click();
      await page.getByRole('menuitem', { name: 'عدّل المنشور' }).click();
    }
    async function save() {
      await dialog.getByRole('button', { name: 'احفظ', exact: true }).click();
      await expect(dialog).toBeHidden();
    }

    // A caption-only edit keeps the original source.
    await edit();
    await expect(dialog.getByLabel('صدر البيت 1')).toHaveValue(/الشَّعْبُ/u);
    await dialog.getByLabel('التعليق', { exact: true }).fill('تعليق يبقى بعد تعديل البيت');
    await save();
    await expect(card.getByText('تعليق يبقى بعد تعديل البيت')).toBeVisible();
    await expect(source).toBeVisible();

    await edit();
    const replacement = 'يا ليلة طال فيها السهد والسهر';
    await dialog.getByLabel('صدر البيت 1').fill(replacement);
    await dialog.getByLabel('عجز البيت 1').fill('حتى تمنيت أن يأتي بها القمر');
    await save();
    await expect(card.locator('.verse-sadr')).toHaveText(replacement);
    await expect(card.getByText('تعليق يبقى بعد تعديل البيت')).toBeVisible();
    await expect(source).toHaveCount(0);
    await page.reload();
    await expect(card.locator('.verse-sadr')).toHaveText(replacement);
  });
});
