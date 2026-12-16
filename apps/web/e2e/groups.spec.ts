import { expect, test, type BrowserContextOptions } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

test.describe.configure({ mode: 'serial' });

test.describe('open groups', () => {
  let founder: { email: string; handle: string };
  let member: { email: string; handle: string };
  let groupUrl: string;
  const name = `حلقة الاختبار ${Date.now().toString(36)}`;

  test.beforeAll(({}, testInfo) => {
    const p = testInfo.project.name.slice(0, 1);
    const stamp = Date.now().toString(36);
    founder = { email: uniqueEmail(`g-f-${testInfo.project.name}`), handle: `gf${p}_${stamp}` };
    member = { email: uniqueEmail(`g-m-${testInfo.project.name}`), handle: `gm${p}_${stamp}` };
  });

  test('a reader founds a group and sees it listed', async ({ page }) => {
    await signInWithProfile(page, founder.email, founder.handle, 'مؤسس الحلقة');
    await page.goto('/feed');
    await page
      .getByRole('navigation', { name: 'روابط المجلس' })
      .getByRole('link', { name: 'المجموعات' })
      .click();
    await expect(page).toHaveURL(/\/groups$/u);
    await page.getByRole('link', { name: 'أسّس مجموعة' }).click();

    await page.getByRole('button', { name: 'أسّس المجموعة' }).click();
    await expect(page.getByText('اسم المجموعة حرفان على الأقل.')).toBeVisible();
    await page.getByLabel('اسم المجموعة').fill(name);
    await page.getByLabel('وصف قصير (اختياري)').fill('نقرأ المتنبي معًا.');
    await page.getByRole('button', { name: 'أسّس المجموعة' }).click();

    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/u);
    groupUrl = page.url();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.getByTestId('group-members')).toHaveText('1 عضوًا');
    await expect(page.getByText('أنت مؤسّس هذه المجموعة.')).toBeVisible();

    await page.goto('/groups');
    await expect(page.getByTestId('group-list').getByText(name)).toBeVisible();
  });

  test('another reader joins, posts into it, and the post carries the group', async ({
    browser,
  }, testInfo) => {
    const context = await browser.newContext(testInfo.project.use as BrowserContextOptions);
    const page = await context.newPage();
    await signInWithProfile(page, member.email, member.handle, 'عضو الحلقة');

    // Before joining there is no way to publish into it: the composer is a plain one.
    const groupId = groupUrl.split('/').at(-1)!;
    await page.goto(`/compose?group=${groupId}`);
    await expect(page.getByTestId('composer-group')).toHaveCount(0);

    await page.goto(groupUrl);
    await expect(page.getByRole('link', { name: 'انشر في المجموعة' })).toHaveCount(0);
    await page.getByRole('button', { name: 'انضم إلى المجموعة' }).click();
    await expect(page.getByRole('button', { name: 'أنت عضو · غادر' })).toBeVisible();
    await expect(page.getByTestId('group-members')).toHaveText('2 عضوًا');

    await page.getByRole('link', { name: 'انشر في المجموعة' }).click();
    await expect(page.getByTestId('composer-group')).toContainText(name);
    await page.getByText('خاطرة', { exact: true }).click();
    const thought = 'من يحفظ مطلع قصيدة الخيل والليل؟';
    await page.getByLabel('خاطرتك').fill(thought);
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page).toHaveURL(/\/posts\//u);
    const postPath = new URL(page.url()).pathname;
    const groupPath = new URL(groupUrl).pathname;
    const groupBadge = page.getByRole('link', { name: `في «${name}»`, exact: true });
    await expect(groupBadge.and(page.getByTestId('post-group'))).toHaveAttribute('href', groupPath);

    // Match the visible card for this post, not text that other runs also publish.
    const post = page.getByRole('article').filter({
      has: page.getByRole('link').and(page.locator(`a[href="${postPath}"]`)),
    });
    await page.goto(groupUrl);
    await expect(post.getByText(thought, { exact: true })).toBeVisible();
    await page.goto('/feed');
    await expect(post.getByText(thought, { exact: true })).toBeVisible();
    await expect(post.getByTestId('post-group').and(groupBadge)).toHaveAttribute('href', groupPath);

    // Leaving works.
    await page.goto(groupUrl);
    await page.getByRole('button', { name: 'أنت عضو · غادر' }).click();
    await expect(page.getByRole('button', { name: 'انضم إلى المجموعة' })).toBeVisible();
    await expect(page.getByTestId('group-members')).toHaveText('1 عضوًا');
    await context.close();
  });
});
