import { expect, test } from '@playwright/test';
import { DUEL_LETTERS } from '../src/lib/duels/shared';
import { expectNoHorizontalOverflow } from './helpers';

test('the standalone library helper has six two-part verses per starting letter', async ({
  page,
  request,
}) => {
  const path = '/duel-helper';
  await page.goto('/library');
  await page.locator(`main a[href="${path}"]`).click();
  const grid = page.getByRole('navigation', { name: 'حرف البداية' });
  await expect(grid.getByRole('link')).toHaveCount(28);
  await expect(page.locator('link[rel=canonical]')).toHaveCount(1);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    'https://diwanlibrary.com' + path,
  );
  expect(await (await request.get('/sitemap.xml')).text()).toContain(
    'https://diwanlibrary.com' + path + '</loc>',
  );
  for (const letter of DUEL_LETTERS) {
    await grid.getByRole('link', { name: letter, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'أبيات تبدأ بحرف ' + letter })).toBeVisible();
    const lines = page.locator('article .verse-sadr');
    expect(await lines.count()).toBeGreaterThanOrEqual(6);
    await expect(page.locator('article .verse-ajuz')).toHaveCount(await lines.count());
    await expect(page.locator('article a[href^="/poems/"]')).toHaveCount(await lines.count());
    for (const line of await lines.allTextContents()) {
      expect(
        line
          .normalize('NFKC')
          .replace(/^[^ء-ي]+/u, '')
          .replace(/^[أإآ]/u, 'ا')[0],
      ).toBe(letter);
    }
    await expectNoHorizontalOverflow(page);
  }
});

test('a letter link survives reload and the reply jumps to the next letter', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/library/topics/duels');
  await page.locator('article a[href="/duel-helper"]').click();
  await page.getByRole('link', { name: 'ق', exact: true }).click();
  await page.reload();
  await expect(page.locator('article a[aria-current="location"]')).toHaveText('ق');
  const entry = page
    .locator('article li')
    .filter({ has: page.locator('a[href="/poems/imru-al-qays-muallaqa#v1"]') });
  const sadr = await entry.locator('.verse-sadr').innerText();
  const ajuz = await entry.locator('.verse-ajuz').innerText();
  await entry.getByRole('button', { name: 'نسخ البيت' }).click();
  await expect(entry.getByRole('button', { name: 'نُسخ البيت' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(sadr + ' * ' + ajuz);
  await entry.getByRole('link', { name: 'الردّ بحرف ل' }).click();
  await expect(page.locator('article a[aria-current="location"]')).toHaveText('ل');
  await expect(page.locator('article .verse-sadr').first()).toBeInViewport();
  await page.goBack();
  await expect(entry).toBeVisible();
  await entry.getByRole('link', { name: 'القصيدة' }).click();
  await expect(page.locator('#v1 .verse-sadr')).toHaveText(sadr);
});
