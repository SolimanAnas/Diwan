import { expect, test } from '@playwright/test';
import { setRole, signInWithProfile, uniqueEmail } from './helpers';

test.describe.configure({ mode: 'serial' });

test.describe('reports, takedowns and the moderation queue', () => {
  let email: string;
  let handle: string;

  test.beforeAll(({}, testInfo) => {
    email = uniqueEmail(`editor-${testInfo.project.name}`);
    handle = `e${testInfo.project.name.slice(0, 1)}_${Date.now().toString(36)}`;
  });

  test('visitors are asked to sign in before reporting', async ({ page }) => {
    await page.goto('/poems/zuhayr-muallaqa');
    await page.getByText('عن هذه القصيدة ومصدرها').click();
    await expect(page.getByRole('link', { name: 'بلّغ عن خطأ (يتطلب الدخول)' })).toHaveAttribute(
      'href',
      '/sign-in?next=%2Fpoems%2Fzuhayr-muallaqa',
    );
  });

  test('a signed-in reader reports a wording error, once', async ({ page }) => {
    await signInWithProfile(page, email, handle, 'محرر الاختبار');
    await page.goto('/poems/zuhayr-muallaqa');
    await page.getByText('عن هذه القصيدة ومصدرها').click();
    await page.getByRole('button', { name: 'بلّغ عن خطأ' }).click();

    const dialog = page.getByRole('dialog', { name: 'بلّغ عن خطأ' });
    await dialog.getByRole('button', { name: 'أرسل البلاغ' }).click();
    await expect(dialog.getByText('اختر سبب البلاغ.')).toBeVisible();

    await dialog.getByText('خطأ في اللفظ أو التشكيل').click();
    await dialog.getByLabel('الصواب في رأيك').fill('تصحيح مقترح للاختبار');
    await dialog.getByLabel('رابط المرجع (اختياري)').fill('http://not-https.example');
    await dialog.getByRole('button', { name: 'أرسل البلاغ' }).click();
    await expect(dialog.getByText('اكتب رابطًا كاملًا يبدأ بـ https://')).toBeVisible();

    await dialog.getByLabel('رابط المرجع (اختياري)').fill('https://example.org/edition');
    await dialog.getByRole('button', { name: 'أرسل البلاغ' }).click();
    await expect(dialog.getByText(/وصل بلاغك/u)).toBeVisible();
    await dialog.getByRole('button', { name: 'إغلاق' }).click();

    // The same report again is recognised as a duplicate.
    await page.getByRole('button', { name: 'بلّغ عن خطأ' }).click();
    await dialog.getByText('خطأ في اللفظ أو التشكيل').click();
    await dialog.getByRole('button', { name: 'أرسل البلاغ' }).click();
    await expect(dialog.getByText('سبق أن أرسلت هذا البلاغ، وهو قيد المراجعة.')).toBeVisible();
  });

  test('a rights holder files a takedown request without an account', async ({ page }) => {
    await page.goto('/about/takedown');
    await page.getByRole('button', { name: 'أرسل الطلب' }).click();
    await expect(page.getByText('اكتب اسمك الكامل.')).toBeVisible();
    await expect(page.getByText('لا نقبل الطلب دون هذا الإقرار.')).toBeVisible();

    await page.getByLabel('الاسم الكامل').fill('صاحب حق للاختبار');
    await page.getByLabel('البريد الإلكتروني').fill(`claimant-${handle}@example.test`);
    await page.getByText('صاحب الحق في العمل').click();
    await page.getByLabel('العمل المحمي').fill('ديوان معاصر للاختبار، صدر سنة ٢٠٢٠.');
    await page.getByLabel('روابط الصفحات المعنية في موقعنا').fill('https://example.org/poems/x');
    await page.getByText(/أقرّ بحسن نية/u).click();
    await page.getByRole('button', { name: 'أرسل الطلب' }).click();
    await expect(page.getByText(/وصل طلبك/u)).toBeVisible();
  });

  test('the moderation queue is hidden from readers and works for moderators', async ({ page }) => {
    await signInWithProfile(page, email, handle, 'محرر الاختبار');
    expect((await page.goto('/moderation'))?.status()).toBe(404);

    await setRole(email, 'moderator');
    await page.goto('/moderation');
    await expect(page.getByRole('heading', { level: 1, name: 'المراجعة' })).toBeVisible();

    const report = page.locator('li', { hasText: 'تصحيح مقترح للاختبار' });
    await expect(report).toBeVisible();
    await report.getByRole('button', { name: 'حُلّ' }).click();
    await expect(report.getByText('اكتب ما فعلته أو سبب الرفض قبل الإغلاق.')).toBeVisible();
    await report
      .getByLabel('ملاحظة المراجعة (مطلوبة للإغلاق)')
      .fill('صُحّح اللفظ على الطبعة المذكورة.');
    await report.getByRole('button', { name: 'حُلّ' }).click();
    await expect(page.locator('li', { hasText: 'تصحيح مقترح للاختبار' })).toHaveCount(0);

    const takedown = page.locator('li', { hasText: `claimant-${handle}@example.test` });
    await expect(takedown).toBeVisible();
    await takedown
      .getByLabel('ملاحظة المراجعة (مطلوبة للإغلاق)')
      .fill('النص المعني ليس في المكتبة.');
    await takedown.getByRole('button', { name: 'رُفض الطلب' }).click();
    await expect(page.locator('li', { hasText: `claimant-${handle}@example.test` })).toHaveCount(0);
  });
});
