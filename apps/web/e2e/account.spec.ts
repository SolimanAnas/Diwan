import { expect, test } from '@playwright/test';
import {
  clearMailbox,
  expectNoHorizontalOverflow,
  readSignInCode,
  signInWithEmail,
  uniqueEmail,
} from './helpers';

test.describe.configure({ mode: 'serial' });

test.describe('account: sign in, onboarding, profile, settings', () => {
  let email: string;
  let handle: string;

  test.beforeAll(({}, testInfo) => {
    // One account per project run, so phone and desktop runs never collide.
    const project = testInfo.project.name.slice(0, 1);
    email = uniqueEmail(`reader-${testInfo.project.name}`);
    handle = `r${project}_${Date.now().toString(36)}`;
  });

  test('a new reader signs in with an email code and creates a profile', async ({ page }) => {
    await signInWithEmail(page, email);
    await expect(page.getByRole('heading', { name: 'عرّف بنفسك' })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByLabel('الاسم').fill('قارئ الاختبار');
    await page.getByLabel('المعرّف').fill('admin');
    await page.getByRole('button', { name: 'احفظ وادخل' }).click();
    await expect(page.getByText('هذا المعرّف محجوز. اختر غيره.')).toBeVisible();

    await page.getByLabel('المعرّف').fill(handle);
    await page.getByRole('button', { name: 'احفظ وادخل' }).click();
    await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
    await expect(page.getByRole('heading', { level: 1, name: 'قارئ الاختبار' })).toBeVisible();
    await expect(page.getByText(`@${handle}`)).toBeVisible();
    // The header switches from «أكمل ملفك» to the account menu straight away.
    await expect(page.getByRole('button', { name: 'حساب قارئ الاختبار' })).toBeVisible();
  });

  test('the reader edits their bio and chooses a dark theme that persists', async ({ page }) => {
    await signInWithEmail(page, email);
    // Existing readers pass straight through onboarding to their profile.
    await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));

    await page.getByRole('button', { name: 'تعديل الملف' }).click();
    await page.getByRole('link', { name: 'البيانات والصورة الشخصية' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'الإعدادات' })).toBeVisible();

    await page.getByLabel('نبذة').fill('أحب المتنبي وأبا تمام.');
    // Gender (to be addressed correctly) and whom to meet in ranked duels.
    await page.getByRole('group', { name: 'الجنس' }).getByRole('button', { name: 'أنثى' }).click();
    await page
      .getByRole('group', { name: 'خصومك في السجال المصنّف' })
      .getByRole('button', { name: 'الإناث فقط' })
      .click();
    await page.getByRole('button', { name: 'احفظ التعديلات' }).click();
    await expect(page.getByText('حُفظت التعديلات.')).toBeVisible();
    await page.reload();
    await expect(page.locator('#settings-profile')).toHaveAttribute('open', '');
    await expect(
      page.getByRole('group', { name: 'الجنس' }).getByRole('button', { name: 'أنثى' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page
        .getByRole('group', { name: 'خصومك في السجال المصنّف' })
        .getByRole('button', { name: 'الإناث فقط' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await page.getByText('داكن', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expectNoHorizontalOverflow(page);

    await page.goto(`/u/${handle}`);
    await expect(page.getByText('أحب المتنبي وأبا تمام.')).toBeVisible();
  });

  test('a wrong code is rejected with a clear message, then the right code works', async ({
    page,
  }) => {
    await clearMailbox(email);
    await page.goto('/sign-in');
    await page.getByLabel('البريد الإلكتروني').fill(email);
    await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
    const code = await readSignInCode(email);
    const wrong = code === '000000' ? '111111' : '000000';

    await page.getByLabel('رمز الدخول').fill(wrong);
    await page.getByRole('button', { name: 'ادخل', exact: true }).click();
    await expect(page.getByText('الرمز غير صحيح. تحقّق منه وأعد كتابته.')).toBeVisible();

    await page.getByLabel('رمز الدخول').fill(code);
    await page.getByRole('button', { name: 'ادخل', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
  });

  test('the reader signs out', async ({ page }) => {
    await signInWithEmail(page, email);
    await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
    await page.goto('/settings');
    await page.getByRole('button', { name: 'الخروج من هذا الجهاز' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'اخرج' }).click();
    await expect(page).toHaveURL(/\/$/u);
    await expect(page.getByRole('banner').getByRole('link', { name: 'الدخول' })).toBeVisible();
  });
});
