import { expect, test } from '@playwright/test';
import { poetryTopics, topicPath } from '../src/content/poetry-topics';
import { expectNoHorizontalOverflow } from './helpers';

test('the library and sitemap list each curated topic with its published verses in order', async ({
  page,
  request,
}) => {
  await page.goto('/library#topics');
  await expect(page.locator('#topics').getByRole('link').first()).toHaveText('أبيات في الزهد');
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const { slug, label } of poetryTopics) {
    const path = topicPath(slug);
    await expect(
      page.locator('#topics').getByRole('link', { name: label, exact: true }),
    ).toHaveAttribute('href', path);
    expect(sitemap).toContain(`<loc>https://diwanlibrary.com${path}</loc>`);
  }
  for (const { slug, title, picks, action } of poetryTopics) {
    const path = topicPath(slug);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      `https://diwanlibrary.com${path}`,
    );
    await expect(page.locator('article a[href="/app"]')).toBeVisible();
    if (action)
      await expect(page.getByRole('link', { name: action.label })).toHaveAttribute(
        'href',
        action.href,
      );
    const links = await page
      .locator('article a[href^="/poems/"]')
      .evaluateAll((items) => items.map((a) => a.getAttribute('href')));
    expect(links).toEqual(picks.map(({ poem, position }) => `/poems/${poem}#v${position}`));
    await expect(page.locator('article .verse-sadr')).toHaveCount(picks.length);
    await expectNoHorizontalOverflow(page);
  }
});

test('a visitor can jump to the quoted verse and try the guest duel', async ({ page }) => {
  await page.goto('/library/topics/duels');
  const quote = await page.locator('article .verse-sadr').nth(1).innerText();
  await page.locator('a[href="/poems/zuhayr-muallaqa#v60"]').click();
  await expect(page.locator('#v60 .verse-sadr')).toHaveText(quote);
  await expect(page.locator('#v60')).toBeInViewport();
  await page.goBack();
  await page.getByRole('link', { name: 'جرّب المساجلة الآن' }).click();
  await expect(page.getByRole('button', { name: 'ابدأ سجالًا تجريبيًا' })).toBeVisible();
});

test('the library opens collections on request and from topic links', async ({ page }) => {
  await page.goto('/library');
  const toggle = page.locator('details:visible > summary', {
    has: page.locator('#topics-heading'),
  });
  const link = page.locator('#topics a[href="/library/topics/duels"]');
  await expect(link).toBeHidden();
  await toggle.click();
  await expect(link).toBeVisible();
  await toggle.press('Enter');
  await expect(link).toBeHidden();
  await toggle.click();
  await link.click();
  await page.locator('article a[href="/library#topics"]').click();
  await expect(link).toBeVisible();
  await expect(toggle).toBeInViewport();
  await page.goto('/');
  await page.locator('a[href="/library#topics"]').click();
  await expect(link).toBeVisible();
  await expect(toggle).toBeInViewport();
  await expectNoHorizontalOverflow(page);
});

test('the illustrated collections header stays thin and topics use equal-width columns', async ({
  page,
}) => {
  await page.goto('/library#topics');
  const list = page.locator('#topics:visible ul');
  const header = page.locator('details:visible > summary', {
    has: page.locator('#topics-heading'),
  });
  const icon = header.locator('img');
  await expect(icon).toBeVisible();
  await expect
    .poll(() => icon.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);

  for (const [width, columns] of [
    [320, 2],
    [390, 3],
    [1120, 3],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await list.getByRole('link').evaluateAll((links) =>
      links.map((link) => {
        const { top, width, height } = link.getBoundingClientRect();
        return { top, width, height };
      }),
    );
    const first = dimensions[0]!;
    expect(dimensions.filter(({ top }) => top === first.top)).toHaveLength(columns);
    for (const entry of dimensions) {
      expect(Math.abs(entry.width - first.width)).toBeLessThan(1);
      expect(Math.abs(entry.height - first.height)).toBeLessThan(1);
      expect(entry.height).toBeGreaterThanOrEqual(44);
    }
    const headerBox = (await header.boundingBox())!;
    const iconBox = (await icon.boundingBox())!;
    const chevronBox = (await header.locator('svg').boundingBox())!;
    expect(iconBox.x - headerBox.x).toBeLessThanOrEqual(12);
    expect(iconBox.x + iconBox.width).toBeLessThan(chevronBox.x);
    expect(headerBox.height).toBeLessThanOrEqual(49);
    await expectNoHorizontalOverflow(page);
  }
});
