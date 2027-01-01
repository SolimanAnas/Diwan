import { expect, test } from '@playwright/test';
import { E2E_CRON_SECRET, signInWithProfile, uniqueEmail } from './helpers';

const SLUG = 'jamil-ala-layta-rayan';
const PATH = `/poems/${SLUG}`;

/** Publish or unpublish the poem directly in the database, as an editor withdrawing it would. */
async function setPublished(isPublished: boolean) {
  const { createDatabase, schema } = await import('@workspace/db');
  const { eq } = await import('drizzle-orm');
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  const handle = createDatabase(url, { max: 1 });
  try {
    await handle.db.update(schema.poems).set({ isPublished }).where(eq(schema.poems.slug, SLUG));
  } finally {
    await handle.close();
  }
}

test.describe('publication-checked poem pages (production build)', () => {
  // Verify response cache policy using the production build in CI.
  test.skip(!process.env.CI, 'production build verifies response cache policy');

  test('a repeat visit rechecks publication, without caching HTML or exposing reader data', async ({
    page,
  }) => {
    const handle = `sp${Date.now().toString(36)}`;
    await signInWithProfile(page, uniqueEmail('saved-page'), handle, 'قارئ الصفحة المحفوظة');
    await page.request.get(PATH);
    // The signed-in reader's cookies go with this request.
    const repeat = await page.request.get(PATH);
    expect(repeat.status()).toBe(200);
    expect(repeat.headers()['x-nextjs-cache']).not.toBe('HIT');
    // Browsers must ask again, so nobody keeps reading a withdrawn poem from their own cache.
    expect(repeat.headers()['cache-control']).toContain('no-store');
    const html = await repeat.text();
    expect(html).not.toContain(handle);
    expect(html).toContain('بلّغ عن خطأ (يتطلب الدخول)');

    await page.goto(PATH);
    await page.getByText('عن هذه القصيدة ومصدرها').click();
    await expect(page.getByRole('button', { name: 'بلّغ عن خطأ' })).toBeVisible();
  });

  test('a withdrawn poem disappears immediately when the library is refreshed', async ({
    request,
  }) => {
    const refresh = async () => {
      const response = await request.post('/api/library/refresh', {
        headers: { authorization: `Bearer ${E2E_CRON_SECRET}` },
      });
      expect(response.status()).toBe(200);
    };
    const verse = 'verse-hemistich verse-sadr';
    expect(await (await request.get(PATH)).text()).toContain(verse);
    await setPublished(false);
    try {
      await refresh();
      expect(await (await request.get(PATH)).text()).not.toContain(verse);
    } finally {
      await setPublished(true);
      await refresh();
    }
    expect(await (await request.get(PATH)).text()).toContain(verse);
  });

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
