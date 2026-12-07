import { expect, test, type BrowserContext } from '@playwright/test';
import { resultsHeading } from './helpers';

/*
 * Curated/archive source switching without a downloaded archive. The hint cookie is only a
 * hint: with it set but no archive in this browser, every library view must end up on the
 * curated library, the cookie must be cleared, and nothing may break. (The full
 * download/validate/update paths are covered by the manual archive suite; see
 * docs/archive-device-testing.md.)
 */
test.describe('archive hint without an archive', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'diwan-archive', value: '1', url: baseURL! }]);
  });

  async function hintCookie(context: BrowserContext) {
    return (await context.cookies()).some((c) => c.name === 'diwan-archive' && c.value === '1');
  }

  test('a stale hint falls back to curated search results and clears itself', async ({
    page,
    context,
  }) => {
    await page.goto('/library?q=' + encodeURIComponent('اذا الشعب يوما اراد الحياه'));
    // The curated result appears once the client has found no valid archive and refreshed.
    await expect(resultsHeading(page)).toHaveText('نتيجة واحدة', { timeout: 30_000 });
    await expect(page.locator('ol .verse-sadr').first()).toContainText('الشَّعْبُ');
    await expect(page.getByTestId('archive-results')).toHaveCount(0);
    await expect.poll(() => hintCookie(context)).toBe(false);
  });

  test('a stale hint falls back to the curated index and filters', async ({ page, context }) => {
    await page.goto('/library');
    await expect(page.getByRole('heading', { name: 'الشعراء' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('archive-browse')).toHaveCount(0);
    await page.locator('#content summary', { hasText: 'خيارات التصفية' }).click();
    await expect(page.locator('select[name="meter"] option').nth(1)).toBeAttached();
    await expect.poll(() => hintCookie(context)).toBe(false);
  });

  test('an unknown poem or poet says it needs the archive instead of failing', async ({ page }) => {
    for (const path of ['/poems/not-in-the-curated-library', '/poets/not-in-the-curated-library']) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('غير متاح');
      await expect(page.getByRole('link', { name: /حمّل الأرشيف الكامل/u })).toBeVisible();
    }
  });

  test('curated poem pages ignore the hint and keep their full features', async ({ page }) => {
    await page.goto('/library?verified=1');
    await page.locator('ol a[href^="/verses/"]').first().waitFor({ timeout: 30_000 });
    const poemLink = page.locator('ol a[href^="/poems/"]').first();
    await poemLink.click();
    await expect(page.getByRole('button', { name: /محفوظاتي|أضف|حفظ/u }).first()).toBeVisible();
    await expect(page.getByText('هذه القصيدة من الأرشيف')).toHaveCount(0);
  });
});
