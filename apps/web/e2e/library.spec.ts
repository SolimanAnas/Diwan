import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, resultsHeading } from './helpers';

/** The number in the results heading («٣٠ نتيجة», «نتيجتان», «نتيجة واحدة»). */
async function resultCount(page: Page): Promise<number> {
  const heading = resultsHeading(page);
  await expect(heading).toHaveText(/نتيج|نتائج/u);
  const text = (await heading.textContent()) ?? '';
  if (text.includes('نتيجة واحدة')) return 1;
  if (text.includes('نتيجتان')) return 2;
  const digits = text.replace(/[٠-٩]/gu, (d) => String(d.charCodeAt(0) - 0x0660)).match(/\d+/u);
  return digits ? Number(digits[0]) : 0;
}

test.describe('library', () => {
  test('browses from the library to a poet, a poem and a single verse', async ({ page }) => {
    await page.goto('/library');
    await expect(page.getByRole('heading', { level: 1, name: 'المكتبة' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'الشعراء' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.locator('#content summary', { hasText: 'العصر العباسي' }).click();
    await page
      .locator('#poets')
      .getByRole('link', { name: /المتنبي/u })
      .first()
      .click();
    await expect(page).toHaveURL(/\/poets\/al-mutanabbi$/u);
    await expect(page.getByRole('heading', { level: 1, name: 'المتنبي' })).toBeVisible();

    await page.getByRole('link', { name: /على قدر أهل العزم/u }).click();
    await expect(page).toHaveURL(/\/poems\/mutanabbi-ala-qadr$/u);
    await expect(page.getByText('موثّق').first()).toBeVisible();
    await expect(page.getByRole('list', { name: 'الأبيات' }).locator('.verse')).toHaveCount(46);
    await expectNoHorizontalOverflow(page);

    await page.getByRole('link', { name: 'افتح البيت ١', exact: true }).click();
    await expect(page).toHaveURL(/\/verses\/[0-9a-f-]{36}$/u);
    await expect(page.locator('figure .verse-sadr')).toContainText('العَزائِمُ');
    await page.getByRole('link', { name: 'البيت التالي' }).click();
    await expect(page.locator('figure .verse-sadr')).toContainText('صِغارُها');
    await expect(page.getByRole('link', { name: 'البيت السابق' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'شارك' })).toBeVisible();
  });

  test('sorts poets by editorial fame with المتنبي first', async ({ page }) => {
    await page.goto('/library');
    await page.getByRole('link', { name: 'حسب الشهرة' }).click();
    await expect(page).toHaveURL(/poetSort=popular/u);
    const poets = page.getByTestId('library-poet-order');
    await expect(poets.getByRole('link').first()).toHaveAttribute('href', '/poets/al-mutanabbi');
    await expect(page.getByText('اختيار تحريري للأشهر، ثم بقية الشعراء أبجديًا.')).toBeVisible();
    await expect(page.locator('#poets summary', { hasText: 'شعراء المعلّقات' })).toHaveCount(0);
  });

  test('keeps the corrected poet era in the index, profile, and search filters', async ({
    page,
  }) => {
    await page.goto('/library');
    const ayyubid = page.locator('#poets details').filter({
      has: page.locator('summary', { hasText: 'العصر الأيوبي' }),
    });
    await ayyubid.locator('summary').click();
    const poet = ayyubid.locator('a[href="/poets/ibn-al-farid"]');
    await expect(poet).toBeVisible();
    const abbasid = page.locator('#poets details').filter({
      has: page.locator('summary', { hasText: 'العصر العباسي' }),
    });
    await expect(abbasid.locator('a[href="/poets/ibn-al-farid"]')).toHaveCount(0);
    await poet.click();
    await expect(page.getByText('العصر الأيوبي', { exact: true }).first()).toBeVisible();

    await page.goto('/library?era=ayyubid&poet=ibn-al-farid');
    expect(await resultCount(page)).toBeGreaterThan(0);
    await page.goto('/library?era=abbasid&poet=ibn-al-farid');
    await expect(resultsHeading(page)).toHaveText('لا نتائج');
  });

  test('finds a verse typed without diacritics and with spelling variants', async ({ page }) => {
    await page.goto('/library');
    await page
      .getByRole('searchbox', { name: 'ابحث في المكتبة' })
      .fill('اذا الشعب يوما اراد الحياه');
    await page.getByRole('button', { name: 'ابحث', exact: true }).click();
    await expect(page).toHaveURL(/\/library\?q=/u);
    await expect(resultsHeading(page)).toHaveText('نتيجة واحدة');
    await expect(page.locator('ol .verse-sadr').first()).toContainText('الشَّعْبُ');
    await expectNoHorizontalOverflow(page);
  });

  test('finds a famous poem by the name it is known by', async ({ page }) => {
    await page.goto('/library');
    await page.getByRole('searchbox', { name: 'ابحث في المكتبة' }).fill('لامية الطغرائي');
    await page.getByRole('button', { name: 'ابحث', exact: true }).click();
    // Scope to the results region: while the page streams, a hidden buffer holds a second copy.
    const named = page.getByRole('region', { name: /نتيج/u }).getByTestId('named-poems');
    await expect(named.getByRole('link')).toHaveCount(1);
    await expect(named).toContainText('لامية الطغرائي');
    await expectNoHorizontalOverflow(page);
    await named.getByRole('link').click();
    await expect(page).toHaveURL(/\/poems\/tughrai-lamiyyat-al-ajam$/u);
  });

  test('matches poet names and filters by meter', async ({ page }) => {
    await page.goto('/library?q=' + encodeURIComponent('المتنبي'));
    await expect(page.getByRole('heading', { name: 'شعراء' })).toBeVisible();

    await page.goto('/library');
    await page.locator('#content summary', { hasText: 'خيارات التصفية' }).click();
    await page.locator('#content').getByLabel('البحر').selectOption({ label: 'المتقارب' });
    await expect(page).toHaveURL(/meter=mutaqarib/u);
    // The corpus grows, so check a lower bound (the original seed's verses on
    // this meter), not an exact count.
    expect(await resultCount(page)).toBeGreaterThanOrEqual(8);
  });

  test('browses by rhyme letter, including a hamza rhyme, and shows a disputed-style attribution', async ({
    page,
  }) => {
    await page.goto('/library');
    await page.getByRole('link', { name: /^قافية ء/u }).click();
    expect(await resultCount(page)).toBeGreaterThanOrEqual(3);
    // The hamza page lists many verses now, so find this one by search instead of by position.
    await page.goto('/library?q=' + encodeURIComponent('دع الأيام تفعل ما تشاء'));
    await page.getByRole('link', { name: '«دع الأيام تفعل ما تشاء»' }).first().click();
    await expect(page.getByText('منسوب').first()).toBeVisible();
  });

  test('explains when nothing matches and offers to clear the filters', async ({ page }) => {
    await page.goto('/library?q=' + encodeURIComponent('زرافة') + '&meter=tawil');
    await expect(resultsHeading(page)).toHaveText('لا نتائج');
    await page.getByRole('link', { name: 'أزل التصفية وابحث في المكتبة كلها' }).click();
    await expect(page).toHaveURL(/\/library\?q=[^&]+$/u);
  });

  test('unknown poets, poems and verses are 404s', async ({ page }) => {
    // Poets and poems may live in the reader's optional local archive, so an unknown
    // slug renders a noindex page whose client view reports it missing (no archive here).
    for (const path of ['/poets/no-such-poet', '/poems/no-such-poem']) {
      expect((await page.goto(path))?.status()).toBe(200);
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('غير متاح');
    }
    expect((await page.goto('/verses/00000000-0000-4000-8000-000000000000'))?.status()).toBe(404);
  });
});
