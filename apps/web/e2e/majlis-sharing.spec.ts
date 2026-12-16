import { expect, test } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

// A 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

test.describe('majlis sharing: reposts, quotes, picture descriptions', () => {
  test('a picture keeps the description its author wrote', async ({ page }, testInfo) => {
    await signInWithProfile(
      page,
      uniqueEmail(`alt-${testInfo.project.name}`),
      handleFor('pa'),
      'واصف الصور',
    );
    await page.goto('/compose?kind=thought');
    await page.getByLabel('خاطرتك').fill('غروب من شرفتي');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'sunset.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await page.getByLabel('وصف الصورة', { exact: true }).fill('شمس تغيب خلف نخلتين');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);
    await expect(
      page.getByTestId('post-gallery').first().getByAltText('شمس تغيب خلف نخلتين'),
    ).toBeVisible();
  });

  test('a reader reposts and quotes another reader’s post', async ({ browser }, testInfo) => {
    const opts = testInfo.project.use;
    const authorContext = await browser.newContext(opts);
    const readerContext = await browser.newContext(opts);
    const author = await authorContext.newPage();
    const reader = await readerContext.newPage();
    const readerHandle = handleFor('rr');
    const body = `خاطرة تستحق النشر ${Date.now().toString(36)}`;

    try {
      await signInWithProfile(
        author,
        uniqueEmail('repost-author'),
        handleFor('ra'),
        'صاحبة الخاطرة',
      );
      await author.goto('/compose?kind=thought');
      await author.getByLabel('خاطرتك').fill(body);
      await author.getByRole('button', { name: 'انشر', exact: true }).click();
      await author.waitForURL(/\/posts\//u);
      const postUrl = author.url();

      await signInWithProfile(reader, uniqueEmail('repost-reader'), readerHandle, 'قارئ معجب');
      await reader.goto(postUrl);
      const card = reader.locator('article').first();
      await card.getByRole('button', { name: 'أعد النشر أو اقتبس' }).click();
      await reader.getByRole('menuitem', { name: 'أعد النشر' }).click();
      await expect(card.getByRole('button', { name: 'أعدت نشره، خيارات النشر' })).toContainText(
        '١',
      );

      // The repost shows on the reader's profile, labelled.
      await reader.goto(`/u/${readerHandle}`);
      const reposted = reader.getByTestId('feed-list').locator('article').first();
      await expect(reposted).toContainText(body);
      await expect(reposted).toContainText('أعدت نشره');

      // A quote: the reader's words with the original under them.
      await reader.goto(postUrl);
      await reader
        .locator('article')
        .first()
        .getByRole('button', { name: 'أعدت نشره، خيارات النشر' })
        .click();
      await reader.getByRole('menuitem', { name: 'اقتبس' }).click();
      const dialog = reader.getByRole('dialog', { name: 'اقتبس المنشور' });
      await dialog.getByLabel('تعليقك').fill('أوافقك تمامًا');
      await dialog.getByRole('button', { name: 'انشر', exact: true }).click();
      await reader.waitForURL((url) => url.pathname.startsWith('/posts/') && url.href !== postUrl);
      const quote = reader.locator('article').first();
      await expect(quote).toContainText('أوافقك تمامًا');
      await expect(quote.getByTestId('quoted-post')).toContainText(body);

      // The author hears about both.
      await author.goto('/notifications');
      const inbox = author.locator('main');
      await expect(inbox).toContainText('أعاد قارئ معجب نشر منشورك');
      await expect(inbox).toContainText('اقتبس قارئ معجب منشورك');
    } finally {
      await authorContext.close();
      await readerContext.close();
    }
  });
});
