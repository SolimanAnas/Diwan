import { expect, test, type BrowserContextOptions, type Page } from '@playwright/test';
import {
  chooseCard,
  expectNoHorizontalOverflow,
  signInWithProfile,
  typeVerse,
  uniqueEmail,
} from './helpers';

const QIFA_SADR = 'قفا نبك من ذكرى حبيب ومنزل';
const QIFA_AJUZ = 'بسقط اللوى بين الدخول فحومل';

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Record with Chromium's fake microphone and attach the clip to the post being written. */
async function recordAndAttach(page: Page, scope = page.locator('body')) {
  const field = scope.getByTestId('recitation-field');
  const consent = field.getByRole('button', { name: 'أوافق، لنسجّل' });
  if (await consent.isVisible()) await consent.click();
  await field.getByRole('button', { name: 'سجّل بيتك' }).click();
  await field.getByRole('button', { name: 'أوقف التسجيل' }).waitFor();
  await page.waitForTimeout(1_200);
  await field.getByRole('button', { name: 'أوقف التسجيل' }).click();
  await field.getByRole('button', { name: 'أرفق التسجيل' }).click();
  await expect(field.getByTestId('recitation-attached')).toBeVisible();
}

test('recitation posts and voice replies: published voice, honest labels, privacy controls', async ({
  page,
  browser,
}, testInfo) => {
  await signInWithProfile(page, uniqueEmail('reciter'), handleFor('rc'), 'المنشد');

  // A recitation of a library verse: the label is about the text.
  await page.goto('/compose?recite=1');
  await page.getByLabel('صدر البيت').fill(QIFA_SADR);
  await page.getByLabel('عجز البيت').fill(QIFA_AJUZ);
  await expect(page.getByText('موثّق: وجدناه في المكتبة')).toBeVisible();
  await expect(page.getByText('يسمع تسجيلَك كلُّ من يرى منشورك')).toBeVisible();
  await recordAndAttach(page);
  await page.getByRole('button', { name: 'انشر', exact: true }).click();
  await page.waitForURL(/\/posts\/[0-9a-f-]{36}$/u);
  const postUrl = page.url();

  const post = page.locator('article').first();
  await expect(post).toContainText('إلقاء');
  await expect(post).toContainText('النص موثّق');
  await expect(post).toContainText('امرؤ القيس');
  await expect(post.getByTestId('post-audio')).toContainText('بصوت المنشد');
  await expectNoHorizontalOverflow(page);
  const src = await post.locator('audio').getAttribute('src');
  expect(src).toMatch(/^\/api\/audio\/[0-9a-f-]{36}$/u);
  const audioUrl = new URL(src!, postUrl).toString();

  // Published and shared: anyone can hear it, even signed out.
  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(audioUrl)).status()).toBe(200);

  // A second reader replies with their own recited verses (a voice reply).
  const options = testInfo.project.use as BrowserContextOptions;
  const replyContext = await browser.newContext({ ...options, permissions: ['microphone'] });
  const replier = await replyContext.newPage();
  await signInWithProfile(replier, uniqueEmail('replier'), handleFor('rp'), 'المجيب');
  await replier.goto(postUrl);
  const replyForm = replier.locator('#reply');
  await replyForm.getByText('من نظمي', { exact: true }).click();
  await replyForm.getByLabel('صدر البيت 1').fill('أجبتك بالليل والنجوم شاهدة');
  await replyForm.getByLabel('عجز البيت 1').fill('وفي الفؤاد من الإنشاد أصداء');
  await replyForm.getByRole('button', { name: 'أضف إلقاءك بصوتك' }).click();
  await recordAndAttach(replier, replyForm);
  await replyForm.getByRole('button', { name: 'انشر الرد' }).click();
  const reply = replier.locator('article').filter({ hasText: 'أجبتك بالليل' });
  await expect(reply).toContainText('إلقاء من نظمه');
  await expect(reply).toContainText('من نظم صاحبه');
  await expect(reply.getByTestId('post-audio')).toContainText('بصوت المجيب');

  // The author makes their published recordings private: nobody else can play them.
  await page.goto('/settings');
  await page.locator('#settings-voice summary').click();
  await expect(page.getByTestId('sharing-status')).toContainText('يسمع الناس تسجيلاتك المنشورة');
  await page.getByRole('button', { name: 'اجعل تسجيلاتي المنشورة خاصة' }).click();
  await expect(page.getByTestId('sharing-status')).toContainText('خاصة بك');
  expect((await anonymous.request.get(audioUrl)).status()).toBe(404);
  await replier.goto(postUrl);
  await expect(replier.locator('article').first()).toContainText('جعل صاحب المنشور تسجيلاته خاصة.');
  await page.goto(postUrl);
  await expect(page.locator('article').first().getByTestId('post-audio')).toContainText(
    'لا يسمعه غيرك',
  );

  // Deleting the post deletes the recording too.
  await page.locator('article').first().getByRole('button', { name: 'خيارات أخرى' }).click();
  await page.getByRole('menuitem', { name: 'احذف المنشور' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'احذف', exact: true }).click();
  await expect
    .poll(async () => (await page.request.get(audioUrl)).status(), { timeout: 15_000 })
    .toBe(404);

  await anonymous.close();
  await replyContext.close();
});

test('a practice duel recap is shared publicly, then withdrawn', async ({ page, browser }) => {
  const handle = handleFor('rk');
  await signInWithProfile(page, uniqueEmail('recap'), handle, 'المتدرب');
  await page.goto('/duels');
  await page.getByRole('tab', { name: 'سجال مخصّص' }).click();
  await chooseCard(page, /خصم افتراضي/u);
  await page.getByRole('button', { name: 'ابدأ السجال' }).click();
  await page.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);
  const duelUrl = page.url();

  await typeVerse(page, `${QIFA_SADR} *** ${QIFA_AJUZ}`);
  await expect(page.getByTestId('duel-turn')).toHaveCount(2);
  await page.getByRole('button', { name: 'انسحب من السجال' }).click();
  await page.getByRole('button', { name: 'نعم، انسحب' }).click();
  await expect(page.getByTestId('duel-result')).toHaveText('خسرت');

  const recapUrl = `${duelUrl}/recap`;
  const anonymous = await browser.newContext();
  const visitor = await anonymous.newPage();
  expect((await visitor.goto(recapUrl))!.status()).toBe(404);

  await expect(page.getByTestId('recap-status')).toContainText('الملخص خاص بك');
  await page.getByRole('button', { name: 'وافق على نشر الملخص' }).click();
  await expect(page.getByTestId('recap-status')).toContainText('الملخص منشور');

  await visitor.goto(recapUrl);
  await expect(visitor.getByTestId('recap-headline')).toContainText('فاز المُساجِل على المتدرب');
  const turns = visitor.getByTestId('recap-turn');
  await expect(turns).toHaveCount(2);
  await expectNoHorizontalOverflow(visitor);
  // The typed verse keeps its honest labels in public.
  await expect(turns.first()).toContainText('النص موثّق');
  await expect(turns.first()).toContainText('مكتوب');
  await expect(turns.first()).toContainText('قبله الخصم الآلي');
  await expect(turns.nth(1)).toContainText('من المكتبة');
  await visitor.goto(`/u/${handle}?tab=duels`);
  await expect(visitor.getByRole('link', { name: /مع المُساجِل/u })).toBeVisible();

  await page.getByRole('button', { name: 'أوقف النشر' }).click();
  await expect(page.getByTestId('recap-status')).toContainText('الملخص خاص بك');
  expect((await visitor.goto(recapUrl))!.status()).toBe(404);
  await anonymous.close();
});

test('recording a poem: إضافة تسجيل from the poem, listed under تسجيلات, earns points', async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  await signInWithProfile(page, uniqueEmail('poem-rec'), handleFor('pr'), 'المسجّل');

  await page.goto('/poems/mutanabbi-ala-qadr');
  await page.getByRole('link', { name: 'أضف تسجيلك' }).click();
  await expect(page).toHaveURL(/\/compose\?poem=/u);
  await expect(page.getByText('تسجيل قصيدة')).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await recordAndAttach(page);
  await page.getByRole('button', { name: 'انشر التسجيل' }).click();
  await expect(page.getByTestId('recording-published')).toContainText('+١٠ XP');

  // The poem's page was cached before this first recording; it must list it now.
  await page.goto('/poems/mutanabbi-ala-qadr#recordings');
  await expect(page.locator('#recordings').getByTestId('post-audio').first()).toContainText(
    'بصوت المسجّل',
  );

  // A guest who leaves the tab and returns keeps the same player, so a recording playing goes on.
  const guestContext = await browser.newContext(testInfo.project.use as BrowserContextOptions);
  const guest = await guestContext.newPage();
  await guest.goto('/poems/mutanabbi-ala-qadr#recordings');
  const player = guest.locator('#recordings').getByTestId('post-audio').first();
  await expect(player).toContainText('بصوت المسجّل');
  await player.evaluate((element) => element.setAttribute('data-same-player', ''));
  let recordingReads = 0;
  guest.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/poems/')) recordingReads += 1;
  });
  const sessionCheck = guest.waitForResponse('**/api/auth/get-session**');
  await guest.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sessionCheck;
  await guest.waitForTimeout(1_000);
  await expect(guest.locator('#recordings [data-same-player]')).toHaveCount(1);
  expect(recordingReads).toBe(0);
  await guestContext.close();

  await page.goto('/feed?tab=recordings');
  await expect(page.getByRole('link', { name: 'تسجيلات', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByText('تسجيل قصيدة').first()).toBeVisible();

  await page.goto('/duels');
  // Scope to <main>: /duels streams, and for a moment its hidden stream buffer holds a copy.
  await expect(page.getByRole('main').getByTestId('rank-level-card')).toContainText('١٠ XP');
});
