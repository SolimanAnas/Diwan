import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

const origin = 'https://diwanlibrary.com';
const shareImage = '/opengraph-image.jpg';
const play = 'https://play.google.com/store/apps/details?id=com.diwanlibrary.twa';

test('crawlers can find the public collection without search or account URLs', async ({
  request,
}) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  const urls = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/gu)].map((m) => m[1]);
  expect(new Set(urls).size).toBe(urls.length);
  expect(urls).toEqual(
    expect.arrayContaining(
      [
        '/',
        '/app',
        '/poets/imru-al-qays',
        '/poems/mutanabbi-ala-qadr',
        '/matun/alfiyyat-ibn-malik',
      ].map((path) => origin + path),
    ),
  );
  for (const url of urls) {
    expect(url).toMatch(/^https:\/\/diwanlibrary\.com\//u);
    expect(url).not.toMatch(/\?|\/(?:settings|sign-in|api|u|compose|saved)\b/u);
  }
});

test('public pages have stable canonical links and a share image', async ({ page }) => {
  for (const path of [
    '/',
    '/poets/imru-al-qays?sort=length',
    '/poems/mutanabbi-ala-qadr',
    '/app',
  ]) {
    await page.goto(path);
    const canonical = origin + path.split('?')[0];
    // Next can omit the trailing slash on the bare origin.
    await expect(page.locator('link[rel="canonical"]')).toHaveJSProperty('href', canonical);
    const sharedUrl = await page.locator('meta[property="og:url"]').getAttribute('content');
    expect(new URL(sharedUrl!).href).toBe(canonical);
    const preview = await page.locator('meta[property="og:image"]').getAttribute('content');
    expect(new URL(preview!).origin).toBe(origin);
    expect(new URL(preview!).pathname).toBe(shareImage);
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
      'content',
      origin + shareImage,
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      'content',
      'summary_large_image',
    );
    const data = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(data!)).toHaveProperty('@context', 'https://schema.org');
  }
  const imageResponse = await page.request.get(shareImage);
  expect(imageResponse.ok()).toBe(true);
  expect(imageResponse.headers()['content-type']).toContain('image/jpeg');
  expect((await imageResponse.body()).subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  await expect(page.locator('main a[href="https://t.me/Diwan_Testing"]')).toBeVisible();
  await expect(page.locator(`main a[href="${play}"]`)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.goto('/library?q=شعر');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/u);
});
