import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, signInWithProfile, uniqueEmail } from './helpers';

const SPOKEN = 'اذا الشعب يوما اراد الحياه';

function handleFor(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

/** Stand-in for the browser's recogniser (Chrome's needs Google's speech service). */
async function fakeBrowserRecogniser(page: Page, outcome: { text?: string; error?: string }) {
  await page.addInitScript((spec) => {
    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          if (spec.error) {
            this.onerror?.({ error: spec.error });
            return;
          }
          const phrase = Object.assign([{ transcript: spec.text }], { isFinal: true });
          this.onresult?.({ results: [phrase] });
          this.onend?.();
        }, 300);
      }
      stop() {}
    }
    Object.assign(window, {
      SpeechRecognition: FakeRecognition,
      webkitSpeechRecognition: FakeRecognition,
    });
  }, outcome);
}

/** Stand-in for the on-device model's worker: loads in a moment, hears the same phrase. */
async function fakeModelWorker(page: Page) {
  await page.addInitScript((text) => {
    class FakeWorker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror: (() => void) | null = null;
      postMessage(message: { type: string; seq?: number }) {
        if (message.type === 'init') {
          setTimeout(() => this.onmessage?.({ data: { type: 'loading', progress: 0.5 } }), 50);
          setTimeout(() => this.onmessage?.({ data: { type: 'ready' } }), 400);
        } else if (message.type === 'transcribe') {
          setTimeout(
            () => this.onmessage?.({ data: { type: 'transcript', text, seq: message.seq } }),
            50,
          );
        }
      }
      terminate() {}
    }
    Object.assign(window, { Worker: FakeWorker });
  }, SPOKEN);
}

test.describe('voice search in the library', () => {
  test('the mic fills the search with what is said and runs it', async ({ page }) => {
    await fakeBrowserRecogniser(page, { text: SPOKEN });
    await page.goto('/library');
    await page.getByTestId('voice-search').click();
    await expect(page).toHaveURL(/\/library\?q=/u);
    await expect(page.getByRole('searchbox', { name: 'ابحث في المكتبة' })).toHaveValue(SPOKEN);
    await expect(page.locator('ol .verse-sadr').first()).toContainText('الشَّعْبُ');
    await expectNoHorizontalOverflow(page);
  });

  test('says why when the microphone is refused', async ({ page }) => {
    await fakeBrowserRecogniser(page, { error: 'not-allowed' });
    await page.goto('/library');
    await page.getByTestId('voice-search').click();
    await expect(page.getByTestId('voice-search-status')).toContainText(
      'لم يُسمح باستخدام المايكروفون',
    );
    await expect(page).toHaveURL(/\/library$/u);
  });

  test('a reader who chose the on-device model is heard by it, not the browser', async ({
    page,
  }) => {
    // The browser's recogniser would answer with this; the on-device model must win.
    await fakeBrowserRecogniser(page, { text: 'لا يجب أن يظهر هذا' });
    await fakeModelWorker(page);
    await page.addInitScript(() => window.localStorage.setItem('duel.speechEngine', 'offline'));
    await page.goto('/library');
    const mic = page.getByTestId('voice-search');
    await mic.click();
    await expect(page.getByRole('button', { name: 'أوقف الاستماع' })).toBeVisible();
    await page.waitForTimeout(1_500); // Chromium's fake microphone supplies the audio
    await mic.click();
    await expect(page).toHaveURL(/\/library\?q=/u);
    await expect(page.getByRole('searchbox', { name: 'ابحث في المكتبة' })).toHaveValue(SPOKEN);
  });
});

test.describe('voice model prompt before the first duel', () => {
  test('offers the download, runs it, and remembers the answer', async ({ page }) => {
    await fakeModelWorker(page);
    await signInWithProfile(page, uniqueEmail('voice-model'), handleFor('vm'), 'منشد النموذج');
    await page.goto('/duels');
    const prompt = page.getByTestId('voice-model-prompt');
    await expect(prompt).toContainText('نحو ١٣١ ميغابايت');
    await expectNoHorizontalOverflow(page);

    await prompt.getByRole('button', { name: 'نزّل النموذج' }).click();
    await expect(prompt.getByRole('progressbar')).toBeVisible();
    await expect(prompt).toContainText('النموذج جاهز');
    expect(await page.evaluate(() => window.localStorage.getItem('duel.speechEngine'))).toBe(
      'offline',
    );
  });

  test('«later» hides it on this device', async ({ page }) => {
    await signInWithProfile(page, uniqueEmail('voice-later'), handleFor('vl'), 'منشد لاحقًا');
    await page.goto('/duels');
    const prompt = page.getByTestId('voice-model-prompt');
    await prompt.getByRole('button', { name: 'لاحقًا' }).click();
    await expect(prompt).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'السجال', level: 1 })).toBeVisible();
    await expect(page.getByTestId('voice-model-prompt')).toHaveCount(0);
  });
});
