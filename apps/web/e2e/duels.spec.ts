import { expect, test, type Page } from '@playwright/test';
import {
  chooseCard,
  expectNoHorizontalOverflow,
  signInWithProfile,
  typeVerse,
  uniqueEmail,
} from './helpers';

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
  checkCompactLabels = false,
) {
  await page.goto('/duels');
  await expect(page.getByRole('heading', { name: 'السجال', level: 1 })).toBeVisible();
  await page.getByRole('tab', { name: 'سجال مخصّص' }).click();
  await chooseCard(page, new RegExp(opponent, 'u'));
  if (level) await chooseCard(page, new RegExp(level, 'u'));
  if (checkCompactLabels) {
    const original = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 740 });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const name = page.getByTestId('duel-bot-name').filter({ hasText: 'المُساجِل' });
    await expect(name).toBeVisible();
    const metrics = await name.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      const card = node.closest('label')!.getBoundingClientRect();
      return {
        lines: new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top))).size,
        inside: box.left >= card.left && box.right <= card.right,
      };
    });
    expect(metrics).toEqual({ lines: 1, inside: true });
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize(original);
  }
  await page.getByRole('button', { name: 'ابدأ السجال' }).click();
  await page.waitForURL(/\/duels\/[0-9a-f-]{36}$/u);
}

test('practice duel: record, type what was recited, the library answers, recordings stay private', async ({
  page,
}) => {
  const email = uniqueEmail('duel-practice');
  await signInWithProfile(page, email, handleFor('dp'), 'منشد التدريب');
  await startDuel(page, 'خصم افتراضي', 'الجهبذ', true);

  await expect(page.getByTestId('required-letter')).toContainText('البيت الأول حرّ');
  // The opponent is named, and always labelled as a computer opponent.
  await expect(page.getByText('الجهبذ: خصم آلي يجيب من أبيات المكتبة')).toBeVisible();
  await expect(page.getByTestId('their-score')).toContainText('الجهبذ');
  await expect(page.getByTestId('countdown')).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // The microphone asks for consent first (typing does not).
  await expect(page.getByRole('button', { name: 'أوافق، لنسجّل' })).toHaveCount(0);
  await page.getByRole('button', { name: 'سجّل بيتك' }).click();
  await expect(page.getByText('لا نرسل صوتك إلى خدمة خارجية')).toBeVisible();
  await page.getByRole('button', { name: 'أوافق، لنسجّل' }).click();
  // Before a choice, only the speech-to-text picker shows (no «write it yourself» notice).
  await expect(page.getByTestId('dictation-setting')).toBeVisible();
  await expect(page.getByTestId('mock-notice')).toHaveCount(0);

  // A tap records hands-free (Chromium's fake microphone), with a timer, waveform and controls.
  await page.getByRole('button', { name: 'سجّل بيتك' }).click();
  await expect(page.getByTestId('recording-meter')).toBeVisible();
  await page.waitForTimeout(1_500);
  await page.getByRole('button', { name: 'أنهِ التسجيل' }).click();
  await expect(page.getByLabel('استمع إلى تسجيلك')).toBeVisible();

  // No speech-to-text chosen: the text box opens, and the player types the verse. Checking it
  // shows it as the library has it; nothing is sent yet.
  await expect(page.getByTestId('voice-send')).toBeDisabled();
  await page.getByLabel('نص البيت').fill(QIFA);
  await page.getByRole('button', { name: 'تحقّق من النص' }).click();
  await expect(page.getByTestId('verse-preview')).toContainText('قِفا نَبْكِ مِنْ ذِكْرى');
  await expect(page.getByTestId('library-badge')).toContainText('النص من المكتبة');
  await expect(page.getByTestId('duel-turn')).toHaveCount(0);

  // One tap sends the recording and the text; the player typed it, so the opponent reviews it
  // (the bot accepts).
  await page.getByTestId('voice-send').click();

  // The bot answers with a corpus verse starting with ل.
  const turns = page.getByTestId('duel-turn');
  await expect(turns).toHaveCount(2);
  await expect(turns.nth(1)).toContainText('قبله الخصم الآلي');
  await expect(turns.nth(1)).toContainText('امرؤ القيس');
  await expect(turns.nth(0)).toContainText('مقبول وموثّق');
  await expect(turns.nth(0)).toContainText('من المكتبة');
  await expect(turns.nth(0)).toContainText('بحرف ل');
  const heart = turns.nth(0).getByRole('button', { name: 'حفظ البيت في أبيات السجال' });
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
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

  // The signed-in duel's heart uses the same local collection as guest play.
  await page.goto('/saved?tab=duel');
  const savedVerse = page.getByRole('region', { name: 'أبيات السجال' });
  await expect(
    savedVerse.getByRole('button', { name: 'حفظ البيت في أبيات السجال' }),
  ).toHaveAttribute('aria-pressed', 'true');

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
  await page.getByRole('button', { name: 'سجّل بيتك' }).click();
  await expect(page.getByRole('button', { name: 'أوافق، لنسجّل' })).toBeVisible();
  await expect(page.getByTestId('recording-meter')).toHaveCount(0);
});

test('practice duel: speech recognition in the browser fills in the recited verse', async ({
  page,
}, testInfo) => {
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
  await page.getByRole('button', { name: 'سجّل بيتك' }).click();
  await page.getByRole('button', { name: 'أوافق، لنسجّل' }).click();

  // Asked once, with what each choice means; kept on this device.
  const setting = page.getByTestId('dictation-setting');
  await expect(setting).toContainText('قد يرسل متصفحك الصوت إلى خدمة الكلام عنده');
  await setting.getByRole('button', { name: /في المتصفح/u }).click();
  await expect(setting).toContainText('نحوّل إلقاءك إلى نص في متصفحك.');
  await expect(page.getByTestId('mock-notice')).toContainText('يُعرض بيتك على خصمك');

  // On a phone the record button sits within thumb reach: in the lower part of the screen,
  // above the tab bar. (Wider screens keep it in place, under the turn.)
  const record = page.getByTestId('hold-to-record');
  const box = await record.boundingBox();
  const height = page.viewportSize()!.height;
  expect(box!.y + box!.height).toBeLessThanOrEqual(height);
  if (testInfo.project.name === 'phone') expect(box!.y).toBeGreaterThan(height * 0.6);

  // Press and hold, recite, let go: the verse appears as the library has it (voweled, the
  // عجز on its own line), with the recording to listen back to. Nothing is sent yet.
  await record.hover();
  await page.mouse.down();
  await expect(page.getByTestId('recording-meter')).toBeVisible();
  await page.waitForTimeout(1_500);
  await page.mouse.up();
  const preview = page.getByTestId('verse-preview');
  await expect(preview).toContainText('قِفا نَبْكِ مِنْ ذِكْرى حَبيبٍ وَمَنْزِلِ');
  await expect(preview).toContainText('بِسِقْطِ اللِّوى بَيْنَ الدَّخولِ فَحَوْمَلِ');
  await expect(page.getByTestId('library-badge')).toContainText('امرؤ القيس');
  await expect(page.getByLabel('استمع إلى تسجيلك')).toBeVisible();
  await expect(page.getByTestId('duel-turn')).toHaveCount(0);

  // The whole turn fits on the screen: the verse is not hidden behind the bar.
  const card = await preview.boundingBox();
  const dock = await page.getByTestId('thumb-dock').boundingBox();
  expect(card!.y).toBeGreaterThanOrEqual(0);
  expect(card!.y + card!.height).toBeLessThanOrEqual(dock!.y);

  // One tap sends it (the opponent still reviews it; the bot accepts).
  await page.getByTestId('voice-send').click();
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

test('voice bar: slide left cancels, slide up locks, pause and resume, record again before sending', async ({
  page,
}) => {
  await signInWithProfile(page, uniqueEmail('duel-voice'), handleFor('dv'), 'منشد الأزرار');
  await startDuel(page, 'خصم افتراضي');
  const record = page.getByTestId('hold-to-record');
  await record.click();
  await page.getByRole('button', { name: 'أوافق، لنسجّل' }).click();
  await page
    .getByTestId('dictation-setting')
    .getByRole('button', { name: /لا، سأكتب/u })
    .click();
  const meter = page.getByTestId('recording-meter');
  const box = async () => (await record.boundingBox())!;

  // Hold, then slide left: cancelled, nothing kept.
  let at = await box();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await expect(meter).toBeVisible();
  await page.mouse.move(at.x + at.width / 2 - 200, at.y + at.height / 2, { steps: 8 });
  await expect(meter).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByLabel('استمع إلى تسجيلك')).toHaveCount(0);

  // Hold, then slide up: locked, so letting go keeps recording.
  at = await box();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await expect(meter).toBeVisible();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2 - 120, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'أنهِ التسجيل' })).toBeVisible();
  await page.waitForTimeout(1_200);
  await expect(meter).toBeVisible();

  // Pause: the clock stops; resume, then finish.
  await page.getByRole('button', { name: 'أوقف مؤقتًا' }).click();
  await expect(meter).toContainText('التسجيل متوقف مؤقتًا');
  const paused = await meter.textContent();
  await page.waitForTimeout(1_300);
  await expect(meter).toHaveText(paused!);
  await page.getByRole('button', { name: 'تابِع التسجيل' }).click();
  await expect(meter).toContainText('يجري التسجيل');
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'أنهِ التسجيل' }).click();
  await expect(page.getByLabel('استمع إلى تسجيلك')).toBeVisible();

  // Not happy with it: record again (a tap records hands-free). Still one recording to send.
  await page.getByRole('button', { name: 'سجّل بيتك' }).click();
  await page.waitForTimeout(1_000);
  await page.getByRole('button', { name: 'أنهِ التسجيل' }).click();
  await expect(page.getByLabel('استمع إلى تسجيلك')).toHaveCount(1);

  // Typed with the عجز on a new line (the ↵ button splits where the cursor is).
  const field = page.getByLabel('نص البيت');
  await field.fill(ALA.replace(' *** ', ' '));
  await field.evaluate((element: HTMLTextAreaElement) => {
    const at = element.value.indexOf('وتأتي');
    element.setSelectionRange(at, at);
  });
  await page.getByRole('button', { name: '↵ عجز' }).click();
  await expect(field).toHaveValue(ALA.replace(' *** ', '\n'));
  await page.getByRole('button', { name: 'تحقّق من النص' }).click();
  await expect(page.getByTestId('library-badge')).toBeVisible();
  await page.getByTestId('voice-send').click();
  const turns = page.getByTestId('duel-turn');
  await expect(turns).toHaveCount(2);
  await expect(turns.nth(1)).toContainText('المتنبي');
  await expect(turns.nth(1).locator('audio')).toHaveCount(1);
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
    await typeVerse(guest, ORIGINAL, { send: false });
    await expect(guest.getByTestId('verse-preview')).toContainText('لم نجده في المكتبة');
    await guest.getByTestId('voice-send').click();
    await expect(guest.getByTestId('turn-status')).toHaveText('يراجع المضيف بيتك.');

    const review = host.getByTestId('review-panel');
    await expect(review).toContainText('سأكتب في المساء');
    await host.getByRole('button', { name: 'اعترض' }).click();

    // Disputed: no points, no strike, and the turn passes with the letter unchanged.
    await expect(guest.getByTestId('duel-turn').first()).toContainText('اعترض عليه الخصم');
    await expect(guest.getByTestId('turn-status')).toHaveText('دور المضيف: ينشد الآن.');
    await expect(host.getByTestId('required-letter')).toContainText('البيت الأول حرّ');

    // A typed verse goes to the opponent even when the library verifies its text.
    await typeVerse(host, ALA, { send: false });
    await expect(host.getByTestId('library-badge')).toBeVisible();
    await host.getByTestId('voice-send').click();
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
