import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Locator,
  type Page,
} from '@playwright/test';
import { expectNoHorizontalOverflow, setRole, signInWithProfile, uniqueEmail } from './helpers';

test.describe.configure({ mode: 'serial' });

/** A second reader in their own browser context (same device profile as the test). */
async function secondReader(browser: Browser, options: BrowserContextOptions): Promise<Page> {
  const context = await browser.newContext(options);
  return context.newPage();
}

/** Wait for the action response headers instead of the RSC streamed body to close. */
async function clickAndWaitForPostAction(page: Page, button: Locator) {
  const postUrl = page.url();
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === postUrl &&
        response.request().method() === 'POST' &&
        Boolean(response.request().headers()['next-action']),
    ),
    button.click(),
  ]);
  expect(response.ok()).toBe(true);
}

async function publishVerse(page: Page, sadr: string, ajuz: string) {
  await page.goto('/compose?kind=verse');
  await page.getByLabel('صدر البيت').fill(sadr);
  await page.getByLabel('عجز البيت').fill(ajuz);
}

test.describe('social: publishing, following, replies and moderation', () => {
  let poet: { email: string; handle: string };
  let reader: { email: string; handle: string };
  let unverifiedPostUrl: string;
  let thoughtUrl: string;

  test.beforeAll(({}, testInfo) => {
    const p = testInfo.project.name.slice(0, 1);
    const stamp = Date.now().toString(36);
    poet = { email: uniqueEmail(`poet-${testInfo.project.name}`), handle: `p${p}_${stamp}` };
    reader = { email: uniqueEmail(`rdr-${testInfo.project.name}`), handle: `r${p}_${stamp}` };
  });

  test('a typed verse is found in the library and published as verified', async ({ page }) => {
    await signInWithProfile(page, poet.email, poet.handle, 'شاعر الاختبار');
    await publishVerse(page, 'اذا الشعب يوما اراد الحياه', 'فلا بد ان يستجيب القدر');
    await expect(page.getByText('موثّق: وجدناه في المكتبة')).toBeVisible();
    await page.getByRole('button', { name: 'إضافات اختيارية' }).click();
    await page.getByLabel('تعليق (اختياري)').fill('بيت يتجدد كل يوم.');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();

    await expect(page).toHaveURL(/\/posts\/[0-9a-f-]{36}$/u);
    // Published with the library's diacritised wording and a link to its source.
    await expect(page.locator('article .verse-sadr').first()).toContainText('الشَّعْبُ');
    await expect(page.getByRole('link', { name: 'أبو القاسم الشابي' })).toBeVisible();
    await expect(page.getByText('موثّق').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test('an unknown verse is published as unverified, with the poet the reader named', async ({
    page,
  }) => {
    await signInWithProfile(page, poet.email, poet.handle, 'شاعر الاختبار');
    await publishVerse(page, 'يا ليلة طال فيها السهد والسهر', 'حتى تمنيت أن يأتي بها القمر');
    await expect(
      page.getByText('لم نتحقّق من نسبة البيت. يمكنك نشره بوسم «غير موثّق».'),
    ).toBeVisible();
    await page.getByLabel('قائله في رأيك (اختياري)').fill('شاعر من الحي');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page).toHaveURL(/\/posts\//u);
    unverifiedPostUrl = page.url();
    await expect(page.getByText('ينسبه الناشر إلى شاعر من الحي.', { exact: false })).toBeVisible();
  });

  test("a famous verse cannot be published as the reader's own poetry", async ({ page }) => {
    await signInWithProfile(page, poet.email, poet.handle, 'شاعر الاختبار');
    await page.goto('/compose?kind=original');
    await page.getByLabel('صدر البيت 1').fill('الخيل والليل والبيداء تعرفني');
    await page.getByLabel('عجز البيت 1').fill('والسيف والرمح والقرطاس والقلم');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page.getByText(/بيت معروف في المكتبة منسوب إلى المتنبي/u)).toBeVisible();
    // The reader's input survives the error.
    await expect(page.getByLabel('صدر البيت 1')).toHaveValue('الخيل والليل والبيداء تعرفني');

    await page.getByText('خاطرة', { exact: true }).click();
    await page.getByLabel('خاطرتك').fill('أي بيت تبدأ به يومك؟');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page).toHaveURL(/\/posts\//u);
    thoughtUrl = page.url();
  });

  test('another reader follows, likes, saves and replies', async ({ browser }, testInfo) => {
    const page = await secondReader(browser, testInfo.project.use as BrowserContextOptions);
    await signInWithProfile(page, reader.email, reader.handle, 'قارئ ثان');

    await page.goto('/feed?tab=following');
    // Scoped to the page body: the dev server can stream a second, hidden copy.
    await expect(page.locator('#content').getByText('لا منشورات ممن تتابعهم بعد.')).toBeVisible();

    await page.goto(`/u/${poet.handle}`);
    await page.getByRole('button', { name: 'تابِع' }).click();
    await expect(page.getByRole('button', { name: 'تتابعه' })).toBeVisible();

    await page.goto('/feed?tab=following');
    await expect(
      page.locator('#content article').filter({ hasText: 'أي بيت تبدأ به يومك؟' }).first(),
    ).toBeVisible();

    await page.goto(thoughtUrl);
    await clickAndWaitForPostAction(page, page.getByRole('button', { name: 'أعجبني' }));
    await expect(page.getByRole('button', { name: 'ألغِ الإعجاب' })).toContainText('١');
    await clickAndWaitForPostAction(page, page.getByRole('button', { name: 'احفظ' }));
    await expect(page.getByRole('button', { name: 'ألغِ الحفظ' })).toBeVisible();
    // A fresh reader page proves persistence without canceling an in-flight action.
    const persisted = await page.context().newPage();
    try {
      await expect(async () => {
        await persisted.goto(thoughtUrl, { waitUntil: 'domcontentloaded', timeout: 5000 });
        await expect(persisted.getByRole('button', { name: 'ألغِ الإعجاب' })).toContainText('١', {
          timeout: 1500,
        });
        await expect(persisted.getByRole('button', { name: 'ألغِ الحفظ' })).toBeVisible({
          timeout: 1500,
        });
      }).toPass({ timeout: 15000, intervals: [150, 350, 700] });
    } finally {
      await persisted.close();
    }
    await page.reload();
    await expect(page.getByRole('button', { name: 'ألغِ الإعجاب' })).toContainText('١');
    await expect(page.getByRole('button', { name: 'ألغِ الحفظ' })).toBeVisible();

    await page.locator('#reply').getByText('خاطرة', { exact: true }).click();
    await page.locator('#reply').getByLabel('خاطرتك').fill('أبدأ بقفا نبك.');
    await page.locator('#reply').getByRole('button', { name: 'انشر الرد' }).click();
    await expect(page.getByText('أبدأ بقفا نبك.')).toBeVisible();
    await expect(page.getByText(`@${poet.handle}`, { exact: false }).last()).toBeVisible();

    await page.goto('/saved');
    await expect(page.getByText('أي بيت تبدأ به يومك؟')).toBeVisible();
    await page.context().close();
  });

  test('the poet is notified of the follow, the like and the reply', async ({ page }) => {
    await signInWithProfile(page, poet.email, poet.handle, 'شاعر الاختبار');
    await page.setViewportSize({ width: 320, height: 280 });
    await page.goto('/');
    const expected = [
      'ردّ قارئ ثان عليك: «أبدأ بقفا نبك.»',
      'أُعجب قارئ ثان بمنشورك «أي بيت تبدأ به يومك؟»',
      'بدأ قارئ ثان متابعتك',
    ];

    // The header bell, on every screen: a red dot and a ring while unseen, then the panel.
    const bell = page.getByTestId('notification-bell');
    await expect(bell).toHaveAccessibleName('الإشعارات: ٣ جديدة');
    await expect(bell).toHaveAttribute('data-unseen', 'true');
    await bell.click();
    const panel = page.getByTestId('notification-panel');
    await expect(panel.getByRole('listitem')).toHaveCount(3);
    for (const text of expected) await expect(panel).toContainText(text);
    const bounds = (await panel.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(280);
    await expect(bell).toHaveAccessibleName('الإشعارات');
    await expect(bell).not.toHaveAttribute('data-unseen');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await bell.click();
    await panel.getByRole('link', { name: 'عرض الكل' }).click();
    await expect(page).toHaveURL(/\/notifications$/u);
    await expect(
      page.getByTestId('notifications').getByRole('heading', { name: 'السابقة' }),
    ).toBeVisible();
    await page
      .getByTestId('notifications')
      .getByRole('link', { name: /ردّ قارئ ثان/u })
      .click();
    await expect(page.getByText('أبدأ بقفا نبك.')).toBeVisible();
  });

  test('a reported post is hidden by a moderator and leaves the feed', async ({
    browser,
  }, testInfo) => {
    const page = await secondReader(browser, testInfo.project.use as BrowserContextOptions);
    await signInWithProfile(page, reader.email, reader.handle, 'قارئ ثان');

    await page.goto(unverifiedPostUrl);
    await page.getByRole('button', { name: 'خيارات أخرى' }).first().click();
    await page.getByRole('menuitem', { name: 'بلّغ عن المنشور' }).click();
    const dialog = page.getByRole('dialog', { name: 'بلّغ عن المنشور' });
    await dialog.getByText('نسبة خاطئة').click();
    await dialog.getByRole('button', { name: 'أرسل البلاغ' }).click();
    await expect(dialog.getByText('وصل بلاغك، وسيراجعه المشرفون.')).toBeVisible();
    await dialog.getByRole('button', { name: 'إغلاق' }).click();

    // Other runs can publish the same verse. Match the exact post created by this run.
    const postPath = new URL(unverifiedPostUrl).pathname;
    const targetPost = page.locator(`a[href="${postPath}"]`);
    const feedItem = page.locator('#content article').filter({ has: targetPost });
    await page.goto('/feed?tab=discover');
    await expect(feedItem.first()).toBeVisible();

    await setRole(reader.email, 'moderator');
    await page.goto('/moderation');
    const item = page.locator('li').filter({ has: targetPost });
    await expect(item).toHaveCount(1);
    await item.getByLabel('ملاحظة المراجعة (مطلوبة للإغلاق)').fill('نسبة لا مرجع لها.');
    await item.getByRole('button', { name: 'أخفِ المنشور' }).click();
    await expect(item).toHaveCount(0);

    await page.goto('/feed?tab=discover');
    await expect(feedItem).toHaveCount(0);
    expect((await page.goto(unverifiedPostUrl))?.status()).toBe(404);
    await setRole(reader.email, 'user');
    await page.context().close();
  });

  test('blocking hides each reader from the other; authors can delete their posts', async ({
    page,
    browser,
  }, testInfo) => {
    await signInWithProfile(page, poet.email, poet.handle, 'شاعر الاختبار');
    await page.goto(`/u/${reader.handle}`);
    await page.getByRole('button', { name: 'خيارات الحساب' }).click();
    await page.getByRole('menuitem', { name: 'احظر هذا الحساب' }).click();
    await expect(page.getByText(/حظرت هذا الحساب/u)).toBeVisible();

    const other = await secondReader(browser, testInfo.project.use as BrowserContextOptions);
    await signInWithProfile(other, reader.email, reader.handle, 'قارئ ثان');
    await other.goto(`/u/${poet.handle}`);
    await expect(other.getByText('لا يمكنك رؤية منشورات هذا الحساب.')).toBeVisible();
    expect((await other.goto(thoughtUrl))?.status()).toBe(404);
    await other.context().close();

    await page.goto(thoughtUrl);
    await page.getByRole('button', { name: 'خيارات أخرى' }).first().click();
    await page.getByRole('menuitem', { name: 'احذف المنشور' }).click();
    const confirmDelete = page.getByRole('button', { name: 'احذف', exact: true });
    await confirmDelete.click();
    // The confirmation closes only once the post is deleted.
    await expect(confirmDelete).toBeHidden();
    await page.goto(`/u/${poet.handle}`);
    await expect(page.getByText('أي بيت تبدأ به يومك؟')).toHaveCount(0);
  });
});
