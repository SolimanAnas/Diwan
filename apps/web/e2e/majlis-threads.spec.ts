import { type BrowserContextOptions, expect, type Page, test } from '@playwright/test';
import { setRole, signInWithProfile, uniqueEmail } from './helpers';

// A 1x1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

async function replyWithThought(page: Page, text: string) {
  await page.locator('#reply').getByText('خاطرة', { exact: true }).click();
  await page.locator('#reply').getByLabel('خاطرتك').fill(text);
  await page.locator('#reply').getByRole('button', { name: 'انشر الرد' }).click();
  await expect(page.getByText(text)).toBeVisible();
}

test.describe('majlis threads and the team’s post controls', () => {
  test('a reply to a reply sits under it, and its page shows what it answers', async ({
    page,
  }, testInfo) => {
    await signInWithProfile(
      page,
      uniqueEmail(`thr-${testInfo.project.name}`),
      handleFor('th'),
      'محاور المجلس',
    );
    await page.goto('/compose?kind=thought');
    await page.getByLabel('خاطرتك').fill('ما أجمل بيت في الغربة؟');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);
    const rootUrl = page.url();

    await replyWithThought(page, 'بيت ابن زريق عندي');
    await page
      .locator('article')
      .filter({ hasText: 'بيت ابن زريق عندي' })
      .locator('a:has(time)')
      .click();
    await page.waitForURL((url) => url.href !== rootUrl);
    await expect(page.getByTestId('reply-context')).toContainText('ما أجمل بيت في الغربة؟');
    await replyWithThought(page, 'وأنا أختار أبا فراس');

    await page.goto(rootUrl);
    await expect(page.getByRole('heading', { name: 'ردّان' })).toBeVisible();
    await expect(page.getByTestId('nested-replies')).toContainText('وأنا أختار أبا فراس');
    await expect(page.getByTestId('nested-replies')).not.toContainText('بيت ابن زريق عندي');
  });

  test('the team takes one picture out of a post, then removes the post', async ({
    page,
    browser,
  }, testInfo) => {
    const author = {
      email: uniqueEmail(`adm-a-${testInfo.project.name}`),
      handle: handleFor('aa'),
    };
    // Unique per run, so a retry's post is not confused with the first try's on the review page.
    const caption = `صورتان من الرحلة ${author.handle}`;
    await signInWithProfile(page, author.email, author.handle, 'صاحب الصور');
    await page.goto('/compose?kind=thought');
    await page.getByLabel('خاطرتك').fill(caption);
    await page.locator('input[type="file"]').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: PNG },
      { name: 'two.png', mimeType: 'image/png', buffer: PNG },
    ]);
    await expect(page.getByAltText('الصورة المرفقة 2')).toBeVisible();
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);
    const postUrl = page.url();
    await expect(page.getByTestId('post-gallery').first().locator('img')).toHaveCount(2);

    const admin = await browser.newPage(testInfo.project.use as BrowserContextOptions);
    const adminEmail = uniqueEmail(`adm-t-${testInfo.project.name}`);
    await signInWithProfile(admin, adminEmail, handleFor('at'), 'فريق المراجعة');
    await setRole(adminEmail, 'admin');
    try {
      await admin.goto(postUrl);
      await admin.getByRole('button', { name: 'خيارات أخرى' }).first().click();
      await admin.getByRole('menuitem', { name: 'احذف جزءًا منه' }).click();
      const redact = admin.getByRole('dialog', { name: 'احذف جزءًا من المنشور' });
      await redact.getByLabel('الصورة 1', { exact: true }).check();
      await redact.getByLabel('السبب (يصل إلى صاحب المنشور)').fill('صورة لشخص لم يأذن بنشرها');
      await redact.getByRole('button', { name: 'احذف المحدَّد' }).click();
      await expect(redact).toBeHidden();
      await expect(admin.getByTestId('edited-by-team')).toBeVisible();
      await expect(admin.getByTestId('post-gallery')).toHaveCount(0);
      await expect(admin.locator('main').getByAltText('صورة مرفقة بالمنشور')).toHaveCount(1);

      // The author hears about the edit while the post is still up.
      await page.goto('/notifications');
      await expect(page.getByText(/حذف فريق ديوان الصور من منشورك/u)).toBeVisible();

      await admin.getByRole('button', { name: 'خيارات أخرى' }).first().click();
      await admin.getByRole('menuitem', { name: 'أزِل المنشور' }).click();
      const remove = admin.getByRole('dialog', { name: 'أزِل المنشور' });
      await remove.getByLabel('السبب (يصل إلى صاحب المنشور)').fill('مخالفة لآداب المجلس');
      await remove.getByRole('button', { name: 'أزِل المنشور' }).click();
      await admin.waitForURL(/\/moderation/u);
      await expect(admin.getByText(caption)).toBeVisible();
    } finally {
      await setRole(adminEmail, 'user');
      await admin.context().close();
    }

    // Notices about a post that is no longer up are hidden; the removal notice stands alone.
    await page.goto('/notifications');
    await expect(page.getByText(/أزال فريق ديوان أحد منشوراتك/u)).toBeVisible();
    expect((await page.goto(postUrl))?.status()).toBe(404);
  });

  test('a reader sets a cover picture on their profile and takes it off', async ({
    page,
  }, testInfo) => {
    const handle = handleFor('cv');
    await signInWithProfile(
      page,
      uniqueEmail(`cov-${testInfo.project.name}`),
      handle,
      'صاحب الغلاف',
    );
    await page.goto(`/u/${handle}`);
    const edit = page.getByRole('button', { name: 'تعديل الملف' });
    await edit.click();
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'أضف غلافًا' }).click();
    await (
      await picker
    ).setFiles({
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(page.getByTestId('profile-cover')).toBeVisible();
    await page.reload();
    await expect(page.getByAltText('غلاف ملف صاحب الغلاف')).toBeVisible();
    const remove = page.getByRole('button', { name: 'أزل الغلاف' });
    await expect(remove).toBeHidden();
    await edit.click();
    const cover = await page.getByTestId('profile-cover').boundingBox();
    expect((await remove.boundingBox())!.y).toBeGreaterThan(cover!.y + cover!.height);
    page.once('dialog', (dialog) => dialog.dismiss());
    await remove.click();
    await expect(page.getByTestId('profile-cover')).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await remove.click();
    await expect(page.getByTestId('profile-cover')).toHaveCount(0);
    await expect(page.getByText('أضف غلافًا')).toBeVisible();
  });
});
