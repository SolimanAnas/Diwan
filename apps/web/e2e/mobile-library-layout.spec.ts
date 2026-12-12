import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

test.use({ serviceWorkers: 'block' });

test('full-archive poet rows stack consistently and the mobile Library tab shows an open book', async ({
  page,
  context,
  baseURL,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await context.addCookies([{ name: 'diwan-archive', value: '1', url: baseURL! }]);
  const poets = [
    {
      slug: 'ibn-hamdis',
      nameAr: 'ابن حمديس',
      deathYearAh: 527,
      deathYearCe: 1133,
      poemCount: 366,
    },
    {
      slug: 'ibn-khafaja',
      nameAr: 'ابن خفاجة الأندلسي',
      deathYearAh: 533,
      deathYearCe: 1139,
      poemCount: 262,
    },
  ];
  // Exercise the real Library UI without installing or changing an archive.
  await page.route('**/diwan-sqlite-worker.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        self.onmessage = ({ data: { id, method } }) => {
          const result = method === 'init' ? { supported: true, installed: true } : {
            eras: [], meters: [], rhymes: [], popularRhymes: [], starts: [], popularStarts: [],
            poets: ${JSON.stringify(poets)}
          };
          self.postMessage({ id, ok: true, result });
        };
      `,
    }),
  );
  await page.goto('/library?poetSort=name');
  const rows = page
    .getByTestId('archive-browse')
    .getByTestId('library-poet-order')
    .getByRole('listitem');
  await expect(rows).toHaveCount(2);
  const tab = page
    .getByRole('navigation', { name: 'التنقل الرئيسي' })
    .getByRole('link', { name: 'المكتبة' });
  await expect(tab).toHaveAttribute('aria-current', 'page');
  await expect(tab.locator('svg[data-icon="open-book"]')).toBeVisible();

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 740 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    for (const row of await rows.all()) {
      const name = await row.getByTestId('poet-row-name').boundingBox();
      const meta = await row.getByTestId('poet-row-meta').boundingBox();
      expect(meta!.y).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
      const dateLines = await row
        .getByTestId('poet-row-meta')
        .locator('span')
        .first()
        .evaluate((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top))).size;
        });
      expect(dateLines).toBe(1);
    }
    await expectNoHorizontalOverflow(page);
  }
});
