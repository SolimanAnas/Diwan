import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

test.describe('library', () => {
  test('browses from the library to a poet, a poem and a single verse', async ({ page }) => {
    await page.goto('/library');
    await expect(page.getByRole('heading', { level: 1, name: 'المكتبة' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'الشعراء' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page
      .getByRole('link', { name: /المتنبي/u })
      .first()
      .click();
    await expect(page).toHaveURL(/\/poets\/al-mutanabbi$/u);
    await expect(page.getByRole('heading', { level: 1, name: 'المتنبي' })).toBeVisible();

    await page.getByRole('link', { name: /على قدر أهل العزم/u }).click();
    await expect(page).toHaveURL(/\/poems\/mutanabbi-ala-qadr$/u);
    await expect(page.getByText('موثّق').first()).toBeVisible();
    await expect(page.getByRole('list', { name: 'الأبيات' }).locator('.verse')).toHaveCount(13);
    await expectNoHorizontalOverflow(page);

    await page.getByRole('link', { name: 'افتح البيت ١' }).click();
    await expect(page).toHaveURL(/\/verses\/[0-9a-f-]{36}$/u);
    await expect(page.locator('figure .verse-sadr')).toContainText('العَزائِمُ');
    await page.getByRole('link', { name: 'البيت التالي' }).click();
    await expect(page.locator('figure .verse-sadr')).toContainText('صِغارُها');
    await expect(page.getByRole('link', { name: 'البيت السابق' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'شارك' })).toBeVisible();
  });

  test('finds a verse typed without diacritics and with spelling variants', async ({ page }) => {
    await page.goto('/library');
    await page
      .getByRole('searchbox', { name: 'ابحث في المكتبة' })
      .fill('اذا الشعب يوما اراد الحياه');
    await page.getByRole('button', { name: 'ابحث', exact: true }).click();
    await expect(page).toHaveURL(/\/library\?q=/u);
    await expect(page.locator('#results-heading')).toHaveText('نتيجة واحدة');
    await expect(page.locator('ol .verse-sadr').first()).toContainText('الشَّعْبُ');
    await expectNoHorizontalOverflow(page);
  });

  test('matches poet names and filters by meter', async ({ page }) => {
    await page.goto('/library?q=' + encodeURIComponent('المتنبي'));
    await expect(page.getByRole('heading', { name: 'شعراء' })).toBeVisible();

    await page.goto('/library');
    await page.getByLabel('البحر').selectOption({ label: 'المتقارب' });
    await expect(page).toHaveURL(/meter=mutaqarib/u);
    await expect(page.locator('#results-heading')).toHaveText('٨ نتائج');
  });

  test('browses by rhyme letter, including a hamza rhyme, and shows a disputed-style attribution', async ({
    page,
  }) => {
    await page.goto('/library');
    await page.getByRole('link', { name: /^قافية ء/u }).click();
    await expect(page.locator('#results-heading')).toHaveText('٣ نتائج');
    await page.getByRole('link', { name: '«دع الأيام تفعل ما تشاء»' }).first().click();
    await expect(page.getByText('منسوب').first()).toBeVisible();
  });

  test('explains when nothing matches and offers to clear the filters', async ({ page }) => {
    await page.goto('/library?q=' + encodeURIComponent('زرافة') + '&meter=tawil');
    await expect(page.locator('#results-heading')).toHaveText('لا نتائج');
    await page.getByRole('link', { name: 'أزل التصفية وابحث في المكتبة كلها' }).click();
    await expect(page).toHaveURL(/\/library\?q=[^&]+$/u);
  });

  test('unknown poets, poems and verses are 404s', async ({ page }) => {
    expect((await page.goto('/poets/no-such-poet'))?.status()).toBe(404);
    expect((await page.goto('/poems/no-such-poem'))?.status()).toBe(404);
    expect((await page.goto('/verses/00000000-0000-4000-8000-000000000000'))?.status()).toBe(404);
  });
});
