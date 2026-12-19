import { expect, test } from '@playwright/test';
import { typeVerse } from './helpers';

const QIFA = 'قفا نبك من ذكرى حبيب ومنزل *** بسقط اللوى بين الدخول فحومل';

test('a visitor plays duels like a signed-in player and keeps a verse in the device-only favorites', async ({
  page,
}) => {
  const duelRequests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/duels/')) duelRequests.push(pathname);
  });

  await page.goto('/duels');
  await expect(page.getByRole('link', { name: 'سجّل الدخول والعب مجانًا' })).toHaveAttribute(
    'href',
    '/sign-in?next=%2Fduels',
  );
  // The same choices as a signed-in duel against the bot.
  await expect(page.getByRole('radio', { name: /الجهبذ/u })).toBeAttached();
  await page.getByRole('button', { name: 'ابدأ السجال' }).click();
  await expect(page.getByTestId('turn-status')).toHaveText('دورك: أنشِد بيتًا.');
  await expect(page.getByTestId('hold-to-record')).toBeVisible();

  await typeVerse(page, QIFA, { send: false });
  await expect(page.getByTestId('library-badge')).toBeVisible();
  await page.getByTestId('voice-send').click();

  // The bot answers from the whole library, with its citation.
  const bot = page.getByRole('region', { name: 'أبيات السجال' }).getByRole('listitem').first();
  await expect(bot).toContainText('بيت خصمك');
  const citation = bot.getByRole('link');
  await expect(citation).toHaveAttribute('href', /^\/poems\//u);
  const title = (await citation.innerText()).trim();
  const heart = bot.getByRole('button', { name: 'حفظ البيت في أبيات السجال' });
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');

  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'تخطَّ الدور' }).click();
  await expect(page.getByText('فاز خصمك هذه المرّة')).toBeVisible();
  await expect(page.getByText('فاز المُساجِل لأن محاولاتك الثلاث نفدت.')).toBeVisible();
  await expect(page.getByText('تخطّيت الدور ٣ مرّات.')).toBeVisible();

  // No limit on matches: another one starts at once.
  await page.getByRole('button', { name: 'سجال جديد' }).click();
  await expect(page.getByTestId('turn-status')).toHaveText('دورك: أنشِد بيتًا.');
  await expect(page.getByTestId('required-letter')).toContainText('البيت الأول حرّ');

  await page.getByRole('link', { name: 'أبيات السجال المحفوظة' }).click();
  await expect(page.getByRole('button', { name: /أبيات السجال \(/u })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.reload();
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'حفظ البيت في أبيات السجال' }).click();
  await expect(page.getByRole('link', { name: title, exact: true })).toHaveCount(0);
  await page.goto('/duels');
  await expect(page.getByRole('button', { name: 'ابدأ السجال' })).toBeVisible();

  // A signed-out duel only asks the server to check verses and for the bot's answers.
  expect(duelRequests.length).toBeGreaterThan(0);
  expect(duelRequests.every((path) => /^\/api\/duels\/guest\/(verse|bot)$/u.test(path))).toBe(true);
});
