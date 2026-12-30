import { expect, test } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

test('reading font size persists locally, long-press saves verse, poet/poem favorites sync to مكتبتي', async ({
  page,
}) => {
  // 1. Navigate to a poet detail page, favorite the poet and first poem card while signed out.
  await page.goto('/library');
  const muallaqat = page.locator('#content #poets details:visible').filter({
    has: page.locator('summary', { hasText: 'شعراء المعلّقات' }),
  });
  await muallaqat.locator('summary').click();
  await muallaqat.getByRole('link', { name: /امرؤ القيس/u }).click();
  await page.waitForURL(/\/poets\//u);

  const favPoetBtn = page.locator('[data-testid^="favorite-poet"]').first();
  await expect(favPoetBtn).toHaveAttribute('aria-pressed', 'false');
  await favPoetBtn.click();
  await expect(favPoetBtn).toHaveAttribute('aria-pressed', 'true');

  // Open the first poem from the poet page.
  await page.locator('a[href^="/poems/"]').first().click();
  await page.waitForURL(/\/poems\//u);

  // 2. Test font-size + / - buttons, actual computed fontSize scaling, and localStorage persistence across reload.
  await page.getByTestId('font-size-toggle').click();
  await expect(page.getByTestId('font-scale-value')).toHaveText('١٠٠٪');
  const beforeFontPx = await page
    .locator('.verse')
    .first()
    .evaluate((el) => parseFloat(window.getComputedStyle(el).fontSize));
  await page.getByTestId('font-increase').click();
  await page.getByTestId('font-increase').click();
  await expect(page.getByTestId('font-scale-value')).toHaveText('١٢٠٪');
  const afterFontPx = await page
    .locator('.verse')
    .first()
    .evaluate((el) => parseFloat(window.getComputedStyle(el).fontSize));
  expect(afterFontPx).toBeGreaterThan(beforeFontPx);
  await page.reload();
  await page.getByTestId('font-size-toggle').click();
  await expect(page.getByTestId('font-scale-value')).toHaveText('١٢٠٪');
  await page.getByTestId('font-decrease').click();
  await expect(page.getByTestId('font-scale-value')).toHaveText('١١٠٪');

  // Favorite the poem on its detail page.
  const favPoemBtn = page.getByTestId('favorite-poem');
  await favPoemBtn.click();
  await expect(favPoemBtn).toHaveAttribute('aria-pressed', 'true');

  // 3. Long-press the first verse to open the action menu and save to مكتبتي.
  const firstVerse = page.locator('.verse').first();
  // The mouse does not scroll: on a short desktop window the verse can sit below the fold.
  await firstVerse.scrollIntoViewIfNeeded();
  const box = await firstVerse.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(550);
  await page.mouse.up();

  const menuSaveBtn = page.getByTestId('verse-menu-save');
  await expect(menuSaveBtn).toBeVisible();
  await expect(menuSaveBtn).toContainText('حفظ في محفوظاتي');
  await menuSaveBtn.click();
  await expect(menuSaveBtn).toContainText('إزالة من محفوظاتي');
  await page.getByRole('button', { name: 'إغلاق' }).click();

  // 4. Visit /saved (مكتبتي) while signed out — items are stored privately in localStorage.
  await page.goto('/saved');
  await expect(page.getByRole('heading', { name: 'محفوظاتي', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'الشعراء المفضّلون' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'القصائد المحفوظة' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'الأبيات المحفوظة' })).toBeVisible();

  // 5. Sign in and verify items sync to the user's account.
  const handle = `lib${Date.now().toString(36)}`;
  await signInWithProfile(page, uniqueEmail('my-library'), handle, 'قارئ مكتبتي');
  await page.goto('/saved');
  await expect(page.getByText('مُزامَنة مع حسابك.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'الشعراء المفضّلون' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'القصائد المحفوظة' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'الأبيات المحفوظة' })).toBeVisible();
});

test('library rhyme and verse-beginning toggles keep letters alphabetically ordered in popular mode', async ({
  page,
}) => {
  await page.goto('/library');

  for (const label of ['نطاق القوافي', 'نطاق أوائل الأبيات']) {
    const group = page.getByRole('group', { name: label });
    await expect(group).toBeVisible();
    await group.getByRole('button', { name: 'الأكثر شهرة' }).click();

    const section = group.locator('xpath=ancestor::section[1]');
    const letters = await section.locator('ul li a span:first-child').allTextContents();
    expect(letters.length).toBeGreaterThan(1);
    const sorted = [...letters].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    expect(letters).toEqual(sorted);
  }
});
