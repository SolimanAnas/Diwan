import { expect, test } from '@playwright/test';

const SLUG = 'jamil-ala-layta-rayan';
const PATH = `/poems/${SLUG}`;

test.describe('publication-checked poem pages (production build)', () => {
  test.skip(!process.env.CI, 'the production build verifies response cache policy');

  test('a repeat visit rechecks publication without caching the HTML', async ({ page }) => {
    expect((await page.request.get(PATH)).status()).toBe(200);
    const repeat = await page.request.get(PATH);
    expect(repeat.status()).toBe(200);
    expect(repeat.headers()['x-nextjs-cache']).not.toBe('HIT');
    // The online HTML must not outlive its shared publication authorization.
    expect(repeat.headers()['cache-control']).toContain('no-store');
    const html = await repeat.text();
    expect(html).toContain('بلّغ عن خطأ (يتطلب الدخول)');

  });

  // Withdrawal and recovery are covered by the mocked publication-snapshot regression suite.
  test('an address that is not a known poem is not saved', async ({ page }) => {
    for (const slug of ['made-up-one', 'made-up-two']) {
      for (const visit of [1, 2]) {
        const response = await page.request.get(`/poems/${slug}`);
        expect(response.status(), `${slug}, visit ${visit}`).toBe(200);
        expect(response.headers()['x-nextjs-cache']).toBeUndefined();
      }
    }
    // Asking for the internal address leads back to the public one.
    const internal = await page.request.get('/poems/saved/made-up-three', { maxRedirects: 0 });
    expect(internal.status()).toBe(307);
    expect(internal.headers()['location']).toMatch(/\/poems\/made-up-three$/u);

    // The reader's own archive is still asked for the poem (there is none here).
    await page.goto('/poems/made-up-one');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('غير متاح');
  });
});

test.describe('links in a long poem (production build)', () => {
  // Links load ahead only in the production build. The service worker would hide the requests.
  test.skip(!process.env.CI, 'links do not load ahead in development');
  test.use({ serviceWorkers: 'block' });

  test('reading a long poem does not load its verse pages', async ({ page }) => {
    const loadedAhead = new Set<string>();
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.searchParams.has('_rsc')) loadedAhead.add(url.pathname);
    });
    await page.goto('/poems/busiri-burda');
    const verses = page.getByRole('list', { name: 'الأبيات' }).locator('.verse');
    const total = await verses.count();
    expect(total).toBeGreaterThan(100);
    for (let index = 0; index < total; index += 6) {
      await verses.nth(index).scrollIntoViewIfNeeded();
      await page.waitForTimeout(50);
    }
    // Other links on the page did load ahead, so the verse links had their chance.
    await expect.poll(() => [...loadedAhead]).toContain('/poets/al-busiri');
    expect([...loadedAhead].filter((path) => path.startsWith('/verses/'))).toEqual([]);
  });
});
