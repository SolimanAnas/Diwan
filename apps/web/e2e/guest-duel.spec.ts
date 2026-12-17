import { expect, test } from '@playwright/test';

test('a visitor completes a duel and keeps a public verse in the device-only favorites tab', async ({
  page,
}) => {
  const duelRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/duels/')) {
      duelRequests.push(request.url());
    }
  });

  await page.goto('/duels');
  await expect(page.getByRole('link', { name: 'سجّل الدخول والعب مجانًا' })).toHaveAttribute(
    'href',
    '/sign-in?next=%2Fduels',
  );
  await page.getByRole('button', { name: 'ابدأ سجالًا تجريبيًا' }).click();
  await page.getByRole('button', { name: 'استعمل بيتًا للبدء' }).click();
  await page.getByRole('button', { name: 'تحقّق من البيت' }).click();
  await expect(page.getByText('البيت موثّق في المكتبة.')).toBeVisible();
  await page.getByRole('button', { name: 'أرسل البيت' }).click();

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
  await expect(page.getByText('أكملت تجربتك المجانية')).toBeVisible();
  expect(duelRequests).toEqual([]);
});
