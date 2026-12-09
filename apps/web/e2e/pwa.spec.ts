import { expect, test } from '@playwright/test';

test('the app is installable: manifest, icons and service worker script', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({
    id: '/',
    start_url: '/',
    display: 'standalone',
    lang: 'ar',
    dir: 'rtl',
  });
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(
    true,
  );
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('image/png');
  }

  const worker = await request.get('/sw.js');
  expect(worker.status()).toBe(200);
  expect(worker.headers()['content-type']).toContain('javascript');
  expect(worker.headers()['cache-control']).toContain('no-cache');

  // The offline page stands alone: no layout, no viewer details.
  const offline = await request.get('/offline');
  expect(offline.status()).toBe(200);
  const html = await offline.text();
  expect(html).toContain('لا اتصال بالإنترنت');
  expect(html).not.toContain('/sign-in');
});

test('offline, pages fall back to the offline page (production build)', async ({
  page,
  context,
}) => {
  // The service worker only registers in production builds (as in CI).
  test.skip(!process.env.CI, 'service worker is off in development');
  await page.goto('/library');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Wait until it controls the page, then go offline.
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);

  await context.setOffline(true);
  await page.goto('/poets/al-mutanabbi');
  await expect(page.getByRole('heading', { name: 'لا اتصال بالإنترنت' })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'أعد المحاولة' }).click();
  await expect(page.getByRole('heading', { name: 'لا اتصال بالإنترنت' })).toHaveCount(0);
});

test('offline, a public page already visited is still readable (production build)', async ({
  page,
  context,
}) => {
  test.skip(!process.env.CI, 'service worker is off in development');
  await page.goto('/poets/al-mutanabbi');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await page.reload(); // stored by the worker on this load
  await page.waitForTimeout(500);

  await context.setOffline(true);
  await page.goto('/poets/al-mutanabbi');
  await expect(page.getByRole('heading', { name: 'لا اتصال بالإنترنت' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // An unvisited personal page (not /feed or /duels, which the offline reader answers) still gets the offline page.
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'لا اتصال بالإنترنت' })).toBeVisible();
  await context.setOffline(false);
});
