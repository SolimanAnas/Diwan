import { expect, test } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

// A 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** Write a number of thoughts straight into the test database, oldest first. */
async function seedThoughts(handle: string, count: number): Promise<void> {
  const { createDatabase, schema } = await import('@workspace/db');
  const { eq } = await import('drizzle-orm');
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  const db = createDatabase(url, { max: 1 });
  try {
    const [profile] = await db.db
      .select({ userId: schema.profiles.userId })
      .from(schema.profiles)
      .where(eq(schema.profiles.handle, handle));
    const start = Date.now() - count * 60_000;
    await db.db.insert(schema.posts).values(
      Array.from({ length: count }, (_, i) => ({
        authorId: profile!.userId,
        kind: 'thought' as const,
        attribution: 'original' as const,
        body: `خاطرة مرقمة ${i + 1}`,
        createdAt: new Date(start + i * 60_000),
      })),
    );
  } finally {
    await db.close();
  }
}

/** Make sure at least one group exists, so the sidebar has something to list. */
async function ensureGroup(name: string): Promise<void> {
  const { createDatabase, schema } = await import('@workspace/db');
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  const db = createDatabase(url, { max: 1 });
  try {
    await db.db.insert(schema.groups).values({ name });
  } finally {
    await db.close();
  }
}

test.describe('majlis feed: gallery, endless list, sidebar', () => {
  test('a post can carry several pictures that open in a viewer', async ({ page }, testInfo) => {
    const stamp = Date.now().toString(36);
    await signInWithProfile(
      page,
      uniqueEmail(`gallery-${testInfo.project.name}`),
      `g${testInfo.project.name.slice(0, 1)}_${stamp}`,
      'صاحب الألبوم',
    );

    await page.goto('/compose?kind=thought');
    await page.getByLabel('خاطرتك').fill('ثلاث صور من رحلة الأمس');
    await page.locator('input[type="file"]').setInputFiles(
      ['a', 'b', 'c'].map((name) => ({
        name: `${name}.png`,
        mimeType: 'image/png',
        buffer: PNG,
      })),
    );
    await expect(page.getByAltText('الصورة المرفقة 3')).toBeVisible();
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);

    const gallery = page.getByTestId('post-gallery').first();
    await expect(gallery.locator('img')).toHaveCount(3);

    await gallery.getByRole('button', { name: 'اعرض الصورة ١ من ٣' }).click();
    const viewer = page.getByRole('dialog', { name: 'صور المنشور' });
    await expect(viewer).toBeVisible();
    await expect(viewer.getByText('١ من ٣')).toBeVisible();
    // Phones swipe or tap the dots; wider screens also get arrows.
    await viewer.getByRole('button', { name: 'الصورة ٢', exact: true }).click();
    await expect(viewer.getByText('٢ من ٣')).toBeVisible();
    if (testInfo.project.name === 'desktop') {
      await viewer.getByRole('button', { name: 'الصورة التالية' }).click();
      await expect(viewer.getByText('٣ من ٣')).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
  });

  test('a long profile keeps loading as the reader scrolls', async ({ page }, testInfo) => {
    const stamp = Date.now().toString(36);
    const handle = `l${testInfo.project.name.slice(0, 1)}_${stamp}`;
    await signInWithProfile(
      page,
      uniqueEmail(`scroll-${testInfo.project.name}`),
      handle,
      'كاتب غزير',
    );
    await seedThoughts(handle, 25);

    await page.goto(`/u/${handle}`);
    const list = page.getByTestId('feed-list');
    await expect(list.locator('article')).toHaveCount(20);
    await expect(list.getByText('خاطرة مرقمة 25', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'منشورات أقدم' }).scrollIntoViewIfNeeded();
    await expect(list.locator('article')).toHaveCount(25);
    await expect(list.getByText('خاطرة مرقمة 1', { exact: true })).toBeVisible();
    await expect(page.getByText('وصلت إلى آخر المنشورات.')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
  });

  test('edits and deletes reach posts loaded further down the list', async ({ page }, testInfo) => {
    const stamp = Date.now().toString(36);
    const handle = `e${testInfo.project.name.slice(0, 1)}_${stamp}`;
    await signInWithProfile(
      page,
      uniqueEmail(`older-${testInfo.project.name}`),
      handle,
      'كاتب يراجع',
    );
    await seedThoughts(handle, 25);

    await page.goto(`/u/${handle}`);
    const list = page.getByTestId('feed-list');
    await expect(list.locator('article')).toHaveCount(20);
    await page.getByRole('link', { name: 'منشورات أقدم' }).scrollIntoViewIfNeeded();
    await expect(list.locator('article')).toHaveCount(25);

    // Both posts below came in with the second page, not the one the server draws.
    const card = (text: string) =>
      list.locator('article').filter({ has: page.getByText(text, { exact: true }) });

    await card('خاطرة مرقمة 2').getByRole('button', { name: 'خيارات أخرى' }).click();
    await page.getByRole('menuitem', { name: 'عدّل المنشور' }).click();
    const editor = page.getByRole('dialog');
    await editor.getByLabel('الخاطرة', { exact: true }).fill('خاطرة ثانية بعد التعديل');
    await editor.getByRole('button', { name: 'احفظ', exact: true }).click();
    await expect(editor).toBeHidden();
    await expect(list.getByText('خاطرة ثانية بعد التعديل', { exact: true })).toBeVisible();
    await expect(list.getByText('خاطرة مرقمة 2', { exact: true })).toHaveCount(0);

    await card('خاطرة مرقمة 1').getByRole('button', { name: 'خيارات أخرى' }).click();
    await page.getByRole('menuitem', { name: 'احذف المنشور' }).click();
    await page.getByRole('button', { name: 'احذف', exact: true }).click();
    await expect(list.getByText('خاطرة مرقمة 1', { exact: true })).toHaveCount(0);
    await expect(list.locator('article')).toHaveCount(24);
  });

  test('the feed shows readers and groups beside it on wide screens', async ({
    page,
  }, testInfo) => {
    await ensureGroup(`مجموعة الجانب ${testInfo.project.name}`);
    await page.goto('/feed');
    // Inside the page: while it streams in, a hidden copy sits at the end of the document.
    const sidebar = page.locator('#content').getByTestId('community-sidebar');
    if (testInfo.project.name === 'desktop') {
      await expect(sidebar).toBeVisible();
      await expect(sidebar.getByRole('heading', { name: 'مجموعات نشطة' })).toBeVisible();
    } else {
      await expect(sidebar).toBeHidden();
    }
  });

  test('each half of a long verse stays on one line', async ({ page }, testInfo) => {
    const stamp = Date.now().toString(36);
    await signInWithProfile(
      page,
      uniqueEmail(`verse-fit-${testInfo.project.name}`),
      `v${testInfo.project.name.slice(0, 1)}_${stamp}`,
      'ناظم الطوال',
    );

    await page.goto('/compose?kind=verse');
    await page.getByLabel('صدر البيت', { exact: true }).fill('وَفي الأَرْضِ مَنْأًى لِلْكَرِيمِ عَنِ الأَذَى');
    await page.getByLabel('عجز البيت', { exact: true }).fill('وَفِيهَا لِمَنْ خَافَ القِلَى مُتَعَزَّلُ');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);

    for (const half of ['.verse-post .verse-sadr', '.verse-post .verse-ajuz']) {
      const lines = await page
        .locator(half)
        .first()
        .evaluate((element) => {
          const style = getComputedStyle(element);
          return element.getBoundingClientRect().height / parseFloat(style.lineHeight);
        });
      expect(lines).toBeLessThan(1.5);
    }
  });
});
