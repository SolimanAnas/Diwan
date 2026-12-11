import { expect, test, type Page } from '@playwright/test';
import { chooseCard, expectNoHorizontalOverflow, signInWithProfile, uniqueEmail } from './helpers';

const QIFA = 'قفا نبك من ذكرى حبيب ومنزل *** بسقط اللوى بين الدخول فحومل';
const ALA = 'على قدر أهل العزم تأتي العزائم *** وتأتي على قدر الكرام المكارم';
const ORIGINAL = 'سأكتب في المساء قصيدة للنخيل *** وأهدي الحروف إلى صديقي الجميل';

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

async function startDuel(
  page: Page,
  opponent: 'صديق' | 'خصم افتراضي',
  level?: 'النديم' | 'المُساجِل' | 'الجهبذ',
) {
  await page.goto('/duels');
  await expect(page.getByRole('heading', { name: 'السجال', level: 1 })).toBeVisible();
  await page.getByRole('tab', { name: 'سجال مخصّص' }).click();
  await chooseCard(page, new RegExp(opponent, 'u'));
  if (level) await chooseCard(page, new RegExp(level, 'u'));
  await page.getByRole('button', { name: 'ابدأ السجال' }).click();
  await page.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);
}

test('practice duel: record, type what was recited, the library answers, recordings stay private', async ({
  page,
}) => {
  const email = uniqueEmail('duel-practice');
  await signInWithProfile(page, email, handleFor('dp'), 'منشد التدريب');
  await startDuel(page, 'خصم افتراضي', 'الجهبذ');

  await expect(page.getByTestId('required-letter')).toContainText('البيت الأول حرّ');
  // The opponent is named, and always labelled as a computer opponent.
  await expect(page.getByText('الجهبذ: خصم آلي يجيب من أبيات المكتبة')).toBeVisible();
  await expect(page.getByTestId('their-score')).toContainText('الجهبذ');
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Consent comes first, then the microphone (Chromium's fake device).
  await expect(page.getByRole('button', { name: 'سجّل بيتك' })).toHaveCount(0);
  await expect(page.getByText('لا نرسل صوتك إلى خدمة خارجية')).toBeVisible();
  await page.getByRole('button', { name: 'أوافق، لنسجّل' }).click();
  // Before a choice, only the speech-to-text picker shows (no «write it yourself» notice).
  await expect(page.getByTestId('dictation-setting')).toBeVisible();
  await expect(page.getByTestId('mock-notice')).toHaveCount(0);
  await page.getByRole('button', { name: 'سجّل بيتك' }).click();
  await page.getByRole('button', { name: 'أوقف التسجيل' }).waitFor();
  await page.waitForTimeout(1_500);
  await page.getByRole('button', { name: 'أوقف التسجيل' }).click();
  await expect(page.getByLabel('استمع إلى تسجيلك')).toBeVisible();
  await page.getByRole('button', { name: 'أرسل البيت' }).click();

  // The mock hears nothing, so the player types the verse.
  await expect(page.getByText('وصل تسجيلك. اكتب نص البيت الذي أنشدته')).toBeVisible();
  await expect(page.getByLabel('تسجيلك')).toBeVisible();
  await page.getByLabel('نص البيت').fill(QIFA);
  await page.getByRole('button', { name: 'تحقّق من النص' }).click();

  // The text is a verified corpus verse, but the player typed it, so it is not
  // accepted on its own: it is confirmed, then reviewed (the bot accepts).
  await expect(page.getByTestId('pending-verse')).toContainText('النص موثّق');
  await expect(page.getByTestId('pending-verse')).toContainText('نصّ صحّحه المنشد');
  await expect(page.getByTestId('typed-review-notice')).toBeVisible();
  await expect(page.getByTestId('duel-turn')).toHaveCount(0);
  await page.getByRole('button', { name: 'أرسله إلى خصمك' }).click();

  // The bot answers with a corpus verse starting with ل.
  const turns = page.getByTestId('duel-turn');
  await expect(turns).toHaveCount(2);
  await expect(turns.nth(1)).toContainText('قبله الخصم الآلي');
  await expect(turns.nth(1)).toContainText('امرؤ القيس');
  await expect(turns.nth(0)).toContainText('مقبول وموثّق');
  await expect(turns.nth(0)).toContainText('من المكتبة');
  await expect(turns.nth(0)).toContainText('بحرف ل');
  await expect(page.getByTestId('my-score')).toContainText('٢');
  await expect(page.getByTestId('turn-status')).toHaveText('دورك: أنشِد بيتًا.');

  // The recording is private: playable by its owner, with no caching.
  const src = await turns.nth(1).locator('audio').getAttribute('src');
  expect(src).toMatch(/^\/api\/audio\/[0-9a-f-]{36}$/u);
  const audio = await page.request.get(src!);
  expect(audio.status()).toBe(200);
  expect(audio.headers()['content-type']).toBe('audio/webm');
  expect(audio.headers()['cache-control']).toContain('no-store');
  const anonymous = await page.context().browser()!.newContext();
  expect((await anonymous.request.get(new URL(src!, page.url()).toString())).status()).toBe(404);
  await anonymous.close();

  // Forfeit (two steps), then the result.
  await page.getByRole('button', { name: 'انسحب من السجال' }).click();
  await page.getByRole('button', { name: 'نعم، انسحب' }).click();
  await expect(page.getByTestId('duel-result')).toHaveText('خسرت');
  const duelUrl = page.url();

  // Settings: delete my recordings; the duel keeps the text but not the audio.
  await page.goto('/settings');
  await page.locator('#settings-voice summary').click();
  await expect(page.getByTestId('consent-status')).toContainText('وافقت على التسجيل الصوتي');
  await expect(page.getByTestId('recording-count')).toHaveText('تسجيل واحد');
  await page.getByRole('button', { name: 'احذف تسجيلاتي' }).click();
  await page.getByRole('button', { name: 'نعم، احذفها' }).click();
  await expect(page.getByText('حُذفت تسجيلاتك.')).toBeVisible();
  await expect(page.getByTestId('recording-count')).toHaveText('لا تسجيلات');
  expect((await page.request.get(src!)).status()).toBe(404);
  await page.getByRole('button', { name: 'اسحب موافقتي' }).click();
  await expect(page.getByTestId('consent-status')).toContainText('لم توافق');

  await page.goto(duelUrl);
  await expect(page.getByText('حُذف التسجيل.')).toBeVisible();

  // Withdrawn consent: the next recording asks again.
  await startDuel(page, 'خصم افتراضي');
  await expect(page.getByRole('button', { name: 'أوافق، لنسجّل' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'سجّل بيتك' })).toHaveCount(0);
});

test('practice duel: speech recognition in the browser fills in the recited verse', async ({
  page,
}) => {
  // Stand-in for the browser's recogniser (Chrome's needs Google's speech service): while the
  // fake microphone records, it "hears" the verse as two phrases (a pause between the
  // hemistichs), unvoweled and with no ***.
  const spoken = QIFA.split(' *** ');
  await page.addInitScript((phrases) => {
    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(
          () => this.onresult?.({ results: phrases.map((transcript) => [{ transcript }]) }),
          300,
        );
      }
      stop() {
        setTimeout(() => this.onend?.(), 50);
      }
    }
    Object.assign(window, {
      SpeechRecognition: FakeRecognition,
      webkitSpeechRecognition: FakeRecognition,
    });
  }, spoken);

  await signInWithProfile(page, uniqueEmail('duel-dictation'), handleFor('dd'), 'منشد الصوت');
  await startDuel(page, 'خصم افتراضي', 'الجهبذ');
  await page.getByRole('button', { name: 'أوافق، لنسجّل' }).click();

  // Asked once, with what each choice means; kept on this device.
  const setting = page.getByTestId('dictation-setting');
  await expect(setting).toContainText('قد يرسل متصفحك الصوت إلى خدمة الكلام عنده');
  await setting.getByRole('button', { name: /في المتصفح/u }).click();
  await expect(setting).toContainText('نحوّل إلقاءك إلى نص في متصفحك.');
  await expect(page.getByTestId('mock-notice')).toContainText('راجِع النص قبل إرساله');

  // The record button sits within thumb reach: in the lower part of the screen.
  const record = page.getByTestId('hold-to-record');
  const box = await record.boundingBox();
  const height = page.viewportSize()!.height;
  expect(box!.y + box!.height).toBeLessThanOrEqual(height);
  expect(box!.y).toBeGreaterThan(height * 0.6);

  // Press and hold, recite, let go.
  await record.hover();
  await page.mouse.down();
  await page.getByRole('button', { name: 'أوقف التسجيل' }).waitFor();
  await page.waitForTimeout(1_500);
  await page.mouse.up();
  await page.getByRole('button', { name: 'أرسل البيت' }).click();

  // No typing and no second tap: the library knows the verse, so it goes to the opponent at
  // once, in the library's voweled text. (The bot reviews and answers.)
  const turns = page.getByTestId('duel-turn');
  await expect(turns).toHaveCount(2);
  await expect(turns.nth(1)).toContainText('امرؤ القيس');
  await expect(turns.nth(1)).toContainText('قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ');

  // The choice is remembered for the next duel.
  await startDuel(page, 'خصم افتراضي');
  await expect(page.getByTestId('dictation-setting')).toContainText(
    'نحوّل إلقاءك إلى نص في متصفحك.',
  );
});

test('friend duel over an invite link: live turns, an unverified verse is challenged', async ({
  browser,
}) => {
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  try {
    await signInWithProfile(host, uniqueEmail('duel-host'), handleFor('dh'), 'المضيف');
    await signInWithProfile(guest, uniqueEmail('duel-guest'), handleFor('dg'), 'الضيف');

    await startDuel(host, 'صديق');
    await expect(host.getByRole('heading', { name: 'ادعُ صديقك' })).toBeVisible();
    const invite = await host.getByTestId('invite-link').textContent();
    const invitePath = new URL(invite!.trim()).pathname;
    expect(invitePath).toMatch(/^\/duels\/join\/[\w-]+$/u);

    await guest.goto(invitePath);
    await expect(guest.getByRole('heading', { name: /المضيف يدعوك/u })).toBeVisible();
    await guest.getByRole('button', { name: 'انضم وابدأ' }).click();
    await guest.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);
    await expect(guest.getByTestId('turn-status')).toHaveText('دورك: أنشِد بيتًا.');

    // The host's page follows over the event stream.
    await expect(host.getByTestId('turn-status')).toHaveText('دور الضيف: ينشد الآن.');

    // The guest types an original verse: not in the library, so it goes to review.
    await guest.getByRole('button', { name: 'اكتب البيت بدلًا من التسجيل' }).click();
    await guest.getByLabel('البيت مكتوبًا').fill(ORIGINAL);
    await guest.getByRole('button', { name: 'تحقّق من النص' }).click();
    await expect(guest.getByTestId('pending-verse')).toContainText('غير موثّق');
    await guest.getByRole('button', { name: 'أرسله إلى خصمك' }).click();
    await expect(guest.getByTestId('turn-status')).toHaveText('يراجع المضيف بيتك.');

    const review = host.getByTestId('review-panel');
    await expect(review).toContainText('سأكتب في المساء');
    await host.getByRole('button', { name: 'اعترض' }).click();

    // Disputed: no points, no strike, and the turn passes with the letter unchanged.
    await expect(guest.getByTestId('duel-turn').first()).toContainText('اعترض عليه الخصم');
    await expect(guest.getByTestId('turn-status')).toHaveText('دور المضيف: ينشد الآن.');
    await expect(host.getByTestId('required-letter')).toContainText('البيت الأول حرّ');

    await host.getByRole('button', { name: 'اكتب البيت بدلًا من التسجيل' }).click();
    await host.getByLabel('البيت مكتوبًا').fill(ALA);
    await host.getByRole('button', { name: 'تحقّق من النص' }).click();
    // A typed verse goes to the opponent even when the library verifies its text.
    await expect(host.getByTestId('pending-verse')).toContainText('النص موثّق');
    await expect(host.getByTestId('pending-verse')).toContainText('مكتوب');
    await host.getByRole('button', { name: 'أرسله إلى خصمك' }).click();
    await expect(guest.getByTestId('review-panel')).toContainText('لكن خصمك كتبه بنفسه');
    await guest.getByRole('button', { name: 'اقبله' }).click();
    await expect(host.getByTestId('duel-turn').first()).toContainText('قبله الخصم');
    await expect(guest.getByTestId('duel-turn').first()).toContainText('المتنبي');
    await expect(guest.getByTestId('required-letter')).toContainText('يبدأ البيت بحرف م');
    await expect(guest.getByTestId('their-score')).toContainText('٢');
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
