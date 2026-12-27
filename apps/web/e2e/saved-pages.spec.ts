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

test.describe('saved poem pages (production build)', () => {
  // Pages are saved only by the production build, which CI tests.
  test.skip(!process.env.CI, 'pages are not saved in development');

  test('a repeat visit is served from the page cache, the same for every reader', async ({
    page,
  }) => {
    const handle = `sp${Date.now().toString(36)}`;
    await signInWithProfile(page, uniqueEmail('saved-page'), handle, 'قارئ الصفحة المحفوظة');
    await page.request.get(PATH);
    // The signed-in reader's cookies go with this request.
    const repeat = await page.request.get(PATH);
    expect(repeat.status()).toBe(200);
    expect(repeat.headers()['x-nextjs-cache']).toBe('HIT');
    // Browsers must ask again, so nobody keeps reading a withdrawn poem from their own cache.
    expect(repeat.headers()['cache-control']).toBe('public, max-age=0, must-revalidate');
    const html = await repeat.text();
    expect(html).not.toContain(handle);
    expect(html).toContain('بلّغ عن خطأ (يتطلب الدخول)');

    await page.goto(PATH);
    await page.getByText('عن هذه القصيدة ومصدرها').click();
    await expect(page.getByRole('button', { name: 'بلّغ عن خطأ' })).toBeVisible();
  });

  test('a withdrawn poem leaves the page cache when the library is refreshed', async ({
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
});
