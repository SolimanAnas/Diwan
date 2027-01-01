import { expect, test, type BrowserContextOptions, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, signInWithProfile, uniqueEmail } from './helpers';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** Move a group's announcement back two days, as if the members' notice had passed. */
async function endOpeningNotice(groupId: string): Promise<void> {
  const { createDatabase, schema } = await import('@workspace/db');
  const { eq } = await import('drizzle-orm');
  const db = createDatabase(
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test',
    { max: 1 },
  );
  try {
    await db.db
      .update(schema.groups)
      .set({ openingAnnouncedAt: new Date(Date.now() - 48 * 3_600_000) })
      .where(eq(schema.groups.id, groupId));
  } finally {
    await db.close();
  }
}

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
    await page.getByRole('link', { name: 'أسّس مجموعة', exact: true }).click();

    await page.getByRole('button', { name: 'أسّس المجموعة' }).click();
    await expect(page.locator('#content').getByText('اسم المجموعة حرفان على الأقل.')).toBeVisible();
    await page.locator('#content').getByLabel('اسم المجموعة').fill(name);
    await page.getByLabel('وصف قصير (اختياري)').fill('نقرأ المتنبي معًا.');
    // The preview follows what is typed.
    await expect(page.getByRole('region', { name: 'معاينة المجموعة' })).toContainText(name);
    await page.getByRole('button', { name: 'أسّس المجموعة' }).click();

    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/u);
    groupUrl = page.url();
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.locator('#content').getByTestId('group-members')).toHaveText('عضو واحد');
    await expect(
      page.locator('#content').getByRole('link', { name: 'إعدادات المجموعة' }),
    ).toBeVisible();
    await expect(page.locator('#content').getByText('لا منشورات بعد.')).toBeVisible();

    // The about tab names the founder and carries the house rules.
    await page
      .getByRole('navigation', { name: 'أقسام المجموعة' })
      .getByRole('link', { name: 'عن المجموعة' })
      .click();
    await expect(page).toHaveURL(/\?tab=about$/u);
    const about = page.locator('#content').getByTestId('group-about');
    await expect(about.getByText('نقرأ المتنبي معًا.')).toBeVisible();
    await expect(about.getByRole('link', { name: 'مؤسس الحلقة' })).toBeVisible();
    await expect(about.getByRole('heading', { name: 'آداب المجموعة' })).toBeVisible();

    // Look inside the page's main content: streamed markup can hold a hidden copy elsewhere.
    await page.goto('/groups');
    await expect(
      page.locator('#content').getByTestId('group-list').getByRole('link', { name }),
    ).toBeVisible();
    await page.goto('/groups?tab=mine');
    await expect(
      page.locator('#content').getByTestId('group-list').getByRole('link', { name }),
    ).toBeVisible();

    // Searching finds it by a word of its name, and an unknown word finds nothing.
    await page.goto('/groups');
    await page.getByRole('searchbox', { name: 'ابحث في المجموعات' }).fill(name);
    await page.getByRole('searchbox', { name: 'ابحث في المجموعات' }).press('Enter');
    await expect(page).toHaveURL(/\/groups\?q=/u);
    const results = page.locator('#content').getByTestId('group-list').getByRole('article');
    await expect(results).toHaveCount(1);
    await expect(results).toContainText(name);
    await page.goto(`/groups?q=${encodeURIComponent(`لا-توجد-${Date.now()}`)}`);
    await expect(page.locator('#content').getByText('لم نجد مجموعة بهذا الاسم.')).toBeVisible();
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
    await expect(page.locator('#content').getByTestId('composer-group')).toHaveCount(0);

    await page.goto(groupUrl);
    await expect(page.getByRole('link', { name: 'انشر في المجموعة' })).toHaveCount(0);
    await page.getByRole('button', { name: 'انضم إلى المجموعة' }).click();
    await expect(page.getByRole('button', { name: 'أنت عضو' })).toBeVisible();
    await expect(page.locator('#content').getByTestId('group-members')).toHaveText('عضوان');

    // Both members are listed, the founder first and marked.
    await page
      .getByRole('navigation', { name: 'أقسام المجموعة' })
      .getByRole('link', { name: 'الأعضاء' })
      .click();
    const members = page.locator('#content').getByTestId('group-member-list').getByRole('listitem');
    await expect(members).toHaveCount(2);
    await expect(members.first()).toContainText('مؤسس الحلقة');
    await expect(members.first()).toContainText('مؤسّسها');
    await expect(members.nth(1)).toContainText('عضو الحلقة');
    await page.goto(groupUrl);

    await page.getByRole('link', { name: 'انشر في المجموعة' }).click();
    await expect(page.locator('#content').getByTestId('composer-group')).toContainText(name);
    await page.locator('#content').getByText('خاطرة', { exact: true }).click();
    const thought = 'من يحفظ مطلع قصيدة الخيل والليل؟';
    await page.getByLabel('خاطرتك').fill(thought);
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page).toHaveURL(/\/posts\//u);
    const postPath = new URL(page.url()).pathname;
    const groupPath = new URL(groupUrl).pathname;
    const groupBadge = page.getByRole('link', { name: `في «${name}»`, exact: true });
    await expect(
      groupBadge.and(page.locator('#content').getByTestId('post-group')),
    ).toHaveAttribute('href', groupPath);

    // Match the visible card for this post, not text that other runs also publish.
    const post = page.getByRole('article').filter({
      has: page.getByRole('link').and(page.locator(`a[href="${postPath}"]`)),
    });
    await page.goto(groupUrl);
    await expect(post.getByText(thought, { exact: true })).toBeVisible();
    // On the group's own page the «في …» badge would only repeat the page.
    await expect(post.getByTestId('post-group')).toHaveCount(0);
    await page.goto('/feed');
    await expect(post.getByText(thought, { exact: true })).toBeVisible();
    await expect(post.getByTestId('post-group').and(groupBadge)).toHaveAttribute('href', groupPath);

    // Leaving asks first; «ابقَ» keeps the membership.
    await page.goto(groupUrl);
    await page.getByRole('button', { name: 'أنت عضو' }).click();
    await page.getByRole('button', { name: 'ابقَ' }).click();
    await expect(page.getByRole('button', { name: 'أنت عضو' })).toBeVisible();
    await page.getByRole('button', { name: 'أنت عضو' }).click();
    await page.getByRole('button', { name: 'غادر المجموعة' }).click();
    await expect(page.getByRole('button', { name: 'انضم إلى المجموعة' })).toBeVisible();
    await expect(page.locator('#content').getByTestId('group-members')).toHaveText('عضو واحد');
    await context.close();
  });

  test('the founder appoints a moderator, pins a post, and bans and unbans a member', async ({
    page,
    browser,
  }, testInfo) => {
    const thought = 'من يحفظ مطلع قصيدة الخيل والليل؟';
    const context = await browser.newContext(testInfo.project.use as BrowserContextOptions);
    const memberPage = await context.newPage();
    await signInWithProfile(memberPage, member.email, member.handle, 'عضو الحلقة');
    await memberPage.goto(groupUrl);
    await memberPage.getByRole('button', { name: 'انضم إلى المجموعة' }).click();
    await expect(memberPage.getByRole('button', { name: 'أنت عضو' })).toBeVisible();

    await signInWithProfile(page, founder.email, founder.handle, 'مؤسس الحلقة');
    await page.goto(`${groupUrl}?tab=members`);
    const row = page
      .locator('#content')
      .getByTestId('group-member-list')
      .getByRole('listitem')
      .filter({ hasText: 'عضو الحلقة' });
    await row.getByRole('button', { name: 'إدارة عضو الحلقة' }).click();
    await page.getByRole('menuitem', { name: 'اجعله منسّقًا' }).click();
    await expect(row.getByTestId('group-role-badge')).toHaveText('منسّق');

    // The founder pins the member's post; it moves into the pinned band at the top.
    await page.goto(groupUrl);
    const card = page.locator('#content').getByRole('article').filter({ hasText: thought });
    await card.getByRole('button', { name: 'خيارات أخرى' }).click();
    await page.getByRole('menuitem', { name: 'ثبّت في المجموعة' }).click();
    const pinned = page.locator('#content').getByTestId('group-pinned');
    await expect(pinned.getByText(thought, { exact: true })).toBeVisible();

    // Banning takes them out and keeps them out until the ban is lifted.
    await page.goto(`${groupUrl}?tab=members`);
    await row.getByRole('button', { name: 'إدارة عضو الحلقة' }).click();
    await page.getByRole('menuitem', { name: 'احظر من المجموعة' }).click();
    await page.getByTestId('group-member-confirm').getByRole('button', { name: 'احظر' }).click();
    await expect(row).toHaveCount(0);
    const bans = page.locator('#content').getByTestId('group-ban-list');
    await expect(bans.getByRole('listitem')).toHaveCount(1);
    await expect(bans).toContainText('عضو الحلقة');

    await memberPage.goto(groupUrl);
    await memberPage.getByRole('button', { name: 'انضم إلى المجموعة' }).click();
    await expect(
      memberPage.getByText('لا يمكنك الانضمام إلى هذه المجموعة.', { exact: true }),
    ).toBeVisible();

    await bans.getByRole('button', { name: 'ارفع الحظر' }).click();
    await expect(page.locator('#content').getByText('لا أحد محظور.')).toBeVisible();
    await context.close();
  });

  test('the founder sets an icon, a category and rules, and can delete a group', async ({
    page,
  }) => {
    await signInWithProfile(page, founder.email, founder.handle, 'مؤسس الحلقة');
    const groupPath = new URL(groupUrl).pathname;

    await page.goto(groupUrl);
    await page.locator('#content').getByRole('link', { name: 'إعدادات المجموعة' }).click();
    await expect(page).toHaveURL(new RegExp(`${groupPath}/settings$`, 'u'));

    const icon = page.getByTestId('group-icon-editor');
    await icon.locator('input[type="file"]').setInputFiles({
      name: 'icon.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(icon.getByRole('button', { name: 'أزل الصورة' })).toBeVisible();

    const form = page.getByTestId('group-settings-form');
    await form.getByLabel('التصنيف').selectOption('poet');
    await form.getByRole('button', { name: 'ابدأ من الآداب العامة' }).click();
    await expect(form.getByTestId('group-rule-list').getByRole('listitem')).toHaveCount(3);
    await form.getByRole('button', { name: 'أضف قاعدة' }).click();
    await form.getByLabel('العنوان').last().fill('بيت واحد في كل منشور');
    await form.getByRole('button', { name: 'احفظ التغييرات' }).click();
    await expect(form.getByText('حُفظت التغييرات.')).toBeVisible();

    await page.goto(`${groupUrl}?tab=about`);
    const about = page.locator('#content').getByTestId('group-about');
    await expect(about.getByTestId('group-rules').getByRole('listitem')).toHaveCount(4);
    await expect(about.getByText('بيت واحد في كل منشور')).toBeVisible();
    await expect(page.locator('#content').getByTestId('group-category')).toHaveText('شاعر بعينه');
    await expect(page.locator('#content').getByTestId('group-icon').first()).toBeVisible();

    // The category chip narrows the directory to it.
    await page.goto('/groups?category=poet');
    await expect(
      page.locator('#content').getByTestId('group-list').getByRole('link', { name }),
    ).toBeVisible();

    // A second group, founded only to be deleted.
    const doomed = `حلقة للحذف ${Date.now().toString(36)}`;
    await page.goto('/groups/new');
    const createGroup = page.locator('#content');
    await createGroup.getByRole('textbox', { name: 'اسم المجموعة', exact: true }).fill(doomed);
    await createGroup.getByRole('button', { name: 'أسّس المجموعة', exact: true }).click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/u);
    await page.goto(`${page.url()}/settings`);
    await page.getByRole('button', { name: 'أريد حذف المجموعة' }).click();
    const confirm = page.getByRole('button', { name: 'احذف المجموعة نهائيًا' });
    await expect(confirm).toBeDisabled();
    await page.getByLabel(`اكتب «${doomed}» للتأكيد`).fill(doomed);
    await confirm.click();
    await expect(page).toHaveURL(/\/groups\?tab=mine&deleted=1$/u);
    await expect(page.locator('#content').getByText('حُذفت المجموعة.')).toBeVisible();
    await expect(
      page.locator('#content').getByTestId('group-list').getByRole('link', { name: doomed }),
    ).toHaveCount(0);
  });
});

test.describe('private groups', () => {
  let founder: { email: string; handle: string };
  let asker: { email: string; handle: string };
  let linked: { email: string; handle: string };
  const name = `حلقة خاصة ${Date.now().toString(36)}`;
  const thought = 'بيت لا يقرؤه إلا أهل الحلقة';

  test.beforeAll(({}, testInfo) => {
    const p = testInfo.project.name.slice(0, 1);
    const stamp = Date.now().toString(36);
    founder = { email: uniqueEmail(`gp-f-${testInfo.project.name}`), handle: `pf${p}_${stamp}` };
    asker = { email: uniqueEmail(`gp-a-${testInfo.project.name}`), handle: `pa${p}_${stamp}` };
    linked = { email: uniqueEmail(`gp-l-${testInfo.project.name}`), handle: `pl${p}_${stamp}` };
  });

  test('a private group keeps its posts for members, who join by request or invite link', async ({
    page,
    browser,
  }, testInfo) => {
    // The founder makes the group private and posts into it.
    await signInWithProfile(page, founder.email, founder.handle, 'مؤسس الخاصة');
    await page.goto('/groups/new');
    await page.locator('#content').getByLabel('اسم المجموعة').fill(name);
    await page.getByRole('button', { name: 'أسّس المجموعة' }).click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/u);
    const groupUrl = page.url();
    const groupId = groupUrl.split('/').at(-1)!;
    await page.goto(`${groupUrl}/settings`);
    const form = page.getByTestId('group-settings-form');
    await form.getByRole('radio', { name: /^خاصة/u }).check();
    await form.getByRole('button', { name: 'احفظ التغييرات' }).click();
    await expect(form.getByText('حُفظت التغييرات.')).toBeVisible();
    await page.goto(`/compose?group=${groupId}`);
    await page.locator('#content').getByText('خاطرة', { exact: true }).click();
    await page.getByLabel('خاطرتك').fill(thought);
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page).toHaveURL(/\/posts\//u);
    const postPath = new URL(page.url()).pathname;
    // A private group's post offers no repost or quote.
    await expect(
      page.locator('#content').getByRole('button', { name: 'أعد النشر أو اقتبس' }),
    ).toHaveCount(0);

    // A reader outside sees that it is private, but not its posts.
    const context = await browser.newContext(testInfo.project.use as BrowserContextOptions);
    const other = await context.newPage();
    await signInWithProfile(other, asker.email, asker.handle, 'طالب الانضمام');
    await other.goto(groupUrl);
    await expect(other.locator('#content').getByTestId('group-visibility')).toHaveText(
      'مجموعة خاصة',
    );
    await expect(other.locator('#content').getByTestId('group-locked')).toBeVisible();
    await expect(other.getByText(thought, { exact: true })).toHaveCount(0);
    await other.goto(postPath);
    await expect(other.getByText(thought, { exact: true })).toHaveCount(0);

    // They ask to join; the founder accepts from the members tab.
    await other.goto(groupUrl);
    await other.getByRole('button', { name: 'اطلب الانضمام' }).click();
    await expect(other.getByTestId('group-request-pending')).toBeVisible();

    await page.goto(`${groupUrl}?tab=members`);
    const requests = page.locator('#content').getByTestId('group-request-list');
    await expect(requests).toContainText('طالب الانضمام');
    await requests.getByRole('button', { name: 'اقبل طالب الانضمام' }).click();
    await expect(requests).toHaveCount(0);

    // Match the visible card for this post, not another copy of the same words.
    const cardOn = (reader: Page) =>
      reader.getByRole('article').filter({
        has: reader.getByRole('link').and(reader.locator(`a[href="${postPath}"]`)),
      });
    await other.goto(groupUrl);
    await expect(cardOn(other).getByText(thought, { exact: true })).toBeVisible();
    await context.close();

    // The founder makes an invite link; a third reader joins through it.
    await page.goto(`${groupUrl}?tab=members`);
    const link = page.locator('#content').getByTestId('group-invite-link');
    await link.getByRole('button', { name: 'أنشئ رابط دعوة' }).click();
    const invitePath = await link.getByTestId('group-invite-url').textContent();
    expect(invitePath).toMatch(/\/join\?code=/u);

    const linkContext = await browser.newContext(testInfo.project.use as BrowserContextOptions);
    const third = await linkContext.newPage();
    await signInWithProfile(third, linked.email, linked.handle, 'قادم بالرابط');
    await third.goto(invitePath!);
    await expect(third.locator('#content').getByTestId('group-join-invite')).toContainText(name);
    await third.getByRole('button', { name: 'انضم إلى المجموعة' }).click();
    await expect(third).toHaveURL(new RegExp(`/groups/${groupId}$`, 'u'));
    await expect(cardOn(third).getByText(thought, { exact: true })).toBeVisible();

    // Deleting the group deletes its posts too: nobody can read them afterwards.
    await page.goto(`${groupUrl}/settings`);
    await expect(page.locator('#content').getByText('وتُحذف معها منشوراتها')).toBeVisible();
    await page.getByRole('button', { name: 'أريد حذف المجموعة' }).click();
    await page.getByLabel(`اكتب «${name}» للتأكيد`).fill(name);
    await page.getByRole('button', { name: 'احذف المجموعة نهائيًا' }).click();
    await expect(page).toHaveURL(/\/groups\?tab=mine&deleted=1$/u);
    expect((await third.goto(postPath))?.status()).toBe(404);
    await expect(third.getByText(thought, { exact: true })).toHaveCount(0);
    await linkContext.close();
  });
});

test.describe('group alerts and mutes', () => {
  let founder: { email: string; handle: string };
  let reader: { email: string; handle: string };
  const name = `حلقة التنبيهات ${Date.now().toString(36)}`;

  test.beforeAll(({}, testInfo) => {
    const p = testInfo.project.name.slice(0, 1);
    const stamp = Date.now().toString(36);
    founder = { email: uniqueEmail(`ga-f-${testInfo.project.name}`), handle: `af${p}_${stamp}` };
    reader = { email: uniqueEmail(`ga-r-${testInfo.project.name}`), handle: `ar${p}_${stamp}` };
  });

  test('a member hears about new posts, and muting keeps the group out of the مجلس', async ({
    page,
    browser,
  }, testInfo) => {
    await signInWithProfile(page, founder.email, founder.handle, 'مؤسس التنبيهات');
    await page.goto('/groups/new');
    await page.locator('#content').getByLabel('اسم المجموعة').fill(name);
    await page.getByRole('button', { name: 'أسّس المجموعة' }).click();
    await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/u);
    const groupUrl = page.url();
    const groupId = groupUrl.split('/').at(-1)!;

    // The reader joins and turns alerts on; they are off until then.
    const context = await browser.newContext(testInfo.project.use as BrowserContextOptions);
    const other = await context.newPage();
    await signInWithProfile(other, reader.email, reader.handle, 'قارئ التنبيهات');
    await other.goto(groupUrl);
    await other.getByRole('button', { name: 'انضم إلى المجموعة' }).click();
    await expect(other.getByRole('button', { name: 'أنت عضو' })).toBeVisible();
    // Role locators skip any hidden copy of the page that is still being swapped in.
    const bell = other.getByRole('button').and(other.getByTestId('group-alerts-toggle'));
    const mute = other.getByRole('button').and(other.getByTestId('group-mute-toggle'));
    await expect(bell).toHaveAttribute('aria-pressed', 'false');
    await bell.click();
    await expect(bell).toHaveAttribute('aria-pressed', 'true');
    await expect(
      other.getByRole('status').and(other.getByTestId('group-feed-status')),
    ).toContainText('سيصلك تنبيه');

    // The founder posts, and the reader is told.
    const thought = `خاطرة للحلقة ${Date.now().toString(36)}`;
    await page.goto(`/compose?group=${groupId}`);
    await page.locator('#content').getByText('خاطرة', { exact: true }).click();
    await page.getByLabel('خاطرتك').fill(thought);
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await expect(page).toHaveURL(/\/posts\//u);
    const postPath = new URL(page.url()).pathname;

    await other.goto('/notifications');
    await expect(other.locator('main')).toContainText(`نشر مؤسس التنبيهات في مجموعة «${name}»`);

    // Muting the group from its post menu in the مجلس takes its posts out of the feed.
    const post = other.getByRole('article').filter({
      has: other.getByRole('link').and(other.locator(`a[href="${postPath}"]`)),
    });
    await other.goto('/feed');
    await expect(post.getByText(thought, { exact: true })).toBeVisible();
    await post.getByRole('button', { name: 'خيارات أخرى' }).click();
    await other.getByRole('menuitem', { name: `اكتم مجموعة «${name}»` }).click();
    await expect(post).toHaveCount(0);
    await other.reload();
    await expect(post).toHaveCount(0);

    // The group page still shows it, with alerts now off and the mute on.
    await other.goto(groupUrl);
    await expect(post.getByText(thought, { exact: true })).toBeVisible();
    await expect(bell).toHaveAttribute('aria-pressed', 'false');
    await expect(mute).toHaveAttribute('aria-pressed', 'true');

    // Unmuting from settings brings it back.
    await other.goto('/settings');
    await other.locator('#settings-muted-groups summary').click();
    const muted = other.getByRole('list').and(other.getByTestId('muted-groups'));
    await expect(muted).toContainText(name);
    await muted.getByRole('button', { name: `ألغِ كتم ${name}` }).click();
    await expect(muted).toHaveCount(0);
    await other.goto('/feed');
    await expect(post.getByText(thought, { exact: true })).toBeVisible();
    await context.close();
  });
});

test('a private group opens after a day of notice, keeping its earlier posts private', async ({
  page,
  browser,
}, testInfo) => {
  const name = `حلقة ستفتح ${Date.now().toString(36)}`;
  const thought = `خاطرة قبل الفتح ${Date.now().toString(36)}`;
  await signInWithProfile(
    page,
    uniqueEmail('opener'),
    `op${Date.now().toString(36)}`,
    'مؤسس الفاتحة',
  );
  await page.goto('/groups/new');
  await page.locator('#content').getByLabel('اسم المجموعة').fill(name);
  await page.getByRole('button', { name: 'أسّس المجموعة' }).click();
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}$/u);
  const groupUrl = page.url();
  const groupId = groupUrl.split('/').at(-1)!;

  const context = await browser.newContext(testInfo.project.use);
  const member = await context.newPage();
  await signInWithProfile(
    member,
    uniqueEmail('opened'),
    `od${Date.now().toString(36)}`,
    'عضو الفاتحة',
  );
  await member.goto(groupUrl);
  await member.getByRole('button', { name: 'انضم إلى المجموعة' }).click();
  await expect(member.getByTestId('group-members').first()).toContainText('عضوان');

  await page.goto(`${groupUrl}/settings`);
  const form = page.getByTestId('group-settings-form');
  await form.getByRole('radio', { name: /^خاصة/u }).check();
  await form.getByRole('button', { name: 'احفظ التغييرات' }).click();
  const opening = page.getByTestId('group-opening');
  await expect(opening).toBeVisible();
  await page.goto(`/compose?group=${groupId}`);
  await page.locator('#content').getByText('خاطرة', { exact: true }).click();
  await page.getByLabel('خاطرتك').fill(thought);
  await page.getByRole('button', { name: 'انشر', exact: true }).click();
  await expect(page).toHaveURL(/\/posts\//u);
  const postUrl = page.url();

  // Announced: members are told, and it cannot open yet.
  await page.goto(`${groupUrl}/settings`);
  await opening.getByRole('button', { name: 'أعلن فتح المجموعة' }).click();
  await expect(opening).toContainText('تستطيع فتح المجموعة بعد');
  await expect(opening.getByRole('button', { name: 'افتح المجموعة الآن' })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await member.goto('/notifications');
  await expect(member.locator('main')).toContainText(`ستُفتح مجموعة «${name}» للجميع بعد يوم`);
  await member.goto(groupUrl);
  await expect(member.locator('#content').getByTestId('group-opening-notice')).toBeVisible();
  await expectNoHorizontalOverflow(member);

  // A day later, the founder opens it.
  await endOpeningNotice(groupId);
  await page.reload();
  await opening.getByRole('button', { name: 'افتح المجموعة الآن' }).click();
  await expect(opening).toHaveCount(0);

  // A visitor reads the group, but not what was written before; the member still does.
  await member.goto(postUrl);
  await expect(member.locator('#content').getByText(thought, { exact: true })).toBeVisible();
  const visitorContext = await browser.newContext(testInfo.project.use);
  const visitor = await visitorContext.newPage();
  await visitor.goto(groupUrl);
  await expect(visitor.locator('#content').getByTestId('group-visibility')).toHaveText(
    'مجموعة مفتوحة',
  );
  await expect(visitor.getByText(thought)).toHaveCount(0);
  await visitor.goto(postUrl);
  await expect(visitor.getByText(thought)).toHaveCount(0);
  await visitorContext.close();
  await context.close();
});
