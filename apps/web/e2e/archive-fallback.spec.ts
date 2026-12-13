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

test('a busy archive keeps its install hint and retries without asking for another download', async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: 'diwan-archive', value: '1', url: baseURL! }]);
  await page.route('**/diwan-sqlite-worker.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        let attempts = 0;
        self.onmessage = ({ data: { id, method } }) => {
          if (method === 'init' && ++attempts === 1) {
            self.postMessage({ id, ok: false, error: 'createSyncAccessHandle: another open Access Handle' });
            return;
          }
          const result = method === 'init'
            ? { supported: true, installed: true, counts: { poets: 1, poems: 1, verses: 1 } }
            : method === 'facets'
              ? { poets: [], eras: [], rhymes: [], popularRhymes: [], starts: [], popularStarts: [], meters: [] }
              : { total: 0, hits: [], hasMore: false };
          self.postMessage({ id, ok: true, result });
        };
      `,
    }),
  );
  await page.goto('/library?q=الصبر');
  const retry = page.getByRole('button', { name: 'أعد المحاولة' }).first();
  await expect(retry).toBeVisible();
  await expect(page.getByText('الأرشيف الكامل غير مُثبّت على هذا الجهاز.')).toHaveCount(0);
  await expect(page.getByText('الأرشيف جاهز للبحث دون إنترنت')).toHaveCount(0);
  await expect(page.getByText(/createSyncAccessHandle/)).toHaveCount(0);
  expect(
    (await context.cookies()).some(
      (cookie) => cookie.name === 'diwan-archive' && cookie.value === '1',
    ),
  ).toBe(true);
  await retry.click();
  await expect(page.getByTestId('archive-results')).toBeVisible();
  await expect(page.getByText('الأرشيف جاهز للبحث دون إنترنت')).toBeVisible();
});
