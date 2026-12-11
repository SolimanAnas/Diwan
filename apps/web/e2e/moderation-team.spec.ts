import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import { setRole, signInWithProfile, uniqueEmail } from './helpers';

test.describe.configure({ mode: 'serial' });

async function secondReader(browser: Browser, options: BrowserContextOptions): Promise<Page> {
  return (await browser.newContext(options)).newPage();
}

function reportForPost(page: Page, postUrl: string) {
  const postPath = new URL(postUrl).pathname;
  return page.getByRole('listitem').filter({
    has: page
      .getByRole('link', { name: 'افتح المنشور', exact: true })
      .and(page.locator(`a[href="${postPath}"]`)),
  });
}

async function publishThought(page: Page, text: string) {
  await page.goto('/compose?kind=original');
  await page.getByText('خاطرة', { exact: true }).click();
  await page.getByLabel('خاطرتك').fill(text);
  await page.getByRole('button', { name: 'انشر', exact: true }).click();
}

test.describe('moderators warn and suspend a reader', () => {
  let author: { email: string; handle: string };
  let team: { email: string; handle: string };
  const thought = 'كلام لا يليق بالمجلس';

  test.beforeAll(({}, testInfo) => {
    const p = testInfo.project.name.slice(0, 1);
    const stamp = Date.now().toString(36);
    author = { email: uniqueEmail(`mt-a-${testInfo.project.name}`), handle: `ma${p}_${stamp}` };
    team = { email: uniqueEmail(`mt-m-${testInfo.project.name}`), handle: `mm${p}_${stamp}` };
  });

  test('a reader publishes, is reported, and is suspended with a reason they can read', async ({
    page,
    browser,
  }, testInfo) => {
    await signInWithProfile(page, author.email, author.handle, 'كاتب الاختبار');
    await publishThought(page, thought);
    await expect(page).toHaveURL(/\/posts\//u);
    const postUrl = page.url();

    const mod = await secondReader(browser, testInfo.project.use as BrowserContextOptions);
    await signInWithProfile(mod, team.email, team.handle, 'مراجع الاختبار');
    await mod.goto(postUrl);
    await mod.getByRole('button', { name: 'خيارات أخرى' }).first().click();
    await mod.getByRole('menuitem', { name: 'بلّغ عن المنشور' }).click();
    const dialog = mod.getByRole('dialog', { name: 'بلّغ عن المنشور' });
    await dialog.getByText('إساءة').click();
    await dialog.getByRole('button', { name: 'أرسل البلاغ' }).click();
    await expect(dialog.getByText('وصل بلاغك، وسيراجعه المشرفون.')).toBeVisible();
    await dialog.getByRole('button', { name: 'إغلاق' }).click();

    await setRole(team.email, 'moderator');
    await mod.goto('/moderation');
    const item = reportForPost(mod, postUrl);
    await expect(item.getByText(thought, { exact: true })).toBeVisible();
    const panel = item.getByTestId('reader-actions');

    // A reason is required: it is what the reader is told.
    await panel.getByRole('button', { name: 'أوقف النشر' }).click();
    await expect(panel.getByText('اكتب السبب؛ سيصل إلى القارئ.')).toBeVisible();

    await panel.getByLabel('السبب (يصل إلى القارئ في إشعاره)').fill('إساءة إلى قارئ آخر');
    await panel.getByLabel('مدة الإيقاف').selectOption('3');
    await panel.getByRole('button', { name: 'أوقف النشر' }).click();
    await expect(panel.getByTestId('suspended-note')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'ارفع الإيقاف' })).toBeVisible();
    await setRole(team.email, 'user');
    await mod.context().close();

    // The reader is told by "the team", with the reason, and cannot publish.
    await page.goto('/notifications');
    await expect(page.getByText(/أوقف فريق ديوان النشر في حسابك/u)).toBeVisible();
    await expect(page.getByText('السبب: إساءة إلى قارئ آخر')).toBeVisible();

    await publishThought(page, 'محاولة جديدة');
    await expect(page.getByText(/نشرك موقوف مؤقتًا حتى/u)).toBeVisible();
    // The words survive the refusal, and reading still works.
    await expect(page.getByLabel('خاطرتك')).toHaveValue('محاولة جديدة');
    await page.goto('/feed');
    await expect(page.locator('#content')).toBeVisible();
  });

  test('a moderator cannot act on another moderator', async ({ page, browser }, testInfo) => {
    const peer = {
      email: uniqueEmail(`mt-p-${testInfo.project.name}`),
      handle: `mp${testInfo.project.name.slice(0, 1)}_${Date.now().toString(36)}`,
    };
    await signInWithProfile(page, peer.email, peer.handle, 'مراجع آخر');
    await setRole(peer.email, 'moderator');
    const mod = await secondReader(browser, testInfo.project.use as BrowserContextOptions);
    await signInWithProfile(mod, team.email, team.handle, 'مراجع الاختبار');
    await setRole(team.email, 'moderator');
    await publishThought(page, 'رأي من مراجع');
    await expect(page).toHaveURL(/\/posts\//u);
    const url = page.url();
    await mod.goto(url);
    await mod.getByRole('button', { name: 'خيارات أخرى' }).first().click();
    await mod.getByRole('menuitem', { name: 'بلّغ عن المنشور' }).click();
    const dialog = mod.getByRole('dialog', { name: 'بلّغ عن المنشور' });
    await dialog.getByText('إساءة').click();
    await dialog.getByRole('button', { name: 'أرسل البلاغ' }).click();
    await expect(dialog.getByText('وصل بلاغك، وسيراجعه المشرفون.')).toBeVisible();
    await mod.goto('/moderation');
    const item = reportForPost(mod, url);
    await expect(item.getByText('رأي من مراجع', { exact: true })).toBeVisible();
    await expect(item.getByTestId('reader-actions')).toHaveCount(0);
    await setRole(team.email, 'user');
    await setRole(peer.email, 'user');
    await mod.context().close();
  });
});
