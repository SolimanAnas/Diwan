import { expect, test } from '@playwright/test';
import { signInWithProfile, uniqueEmail } from './helpers';

test.describe('majlis drafts', () => {
  test('an unfinished thought comes back after a reload and goes once published', async ({
    page,
  }, testInfo) => {
    await signInWithProfile(
      page,
      uniqueEmail(`drf-${testInfo.project.name}`),
      `d${testInfo.project.name.slice(0, 1)}_${Date.now().toString(36)}`,
      'كاتب المسودات',
    );
    await page.goto('/compose?kind=thought');
    await page.getByLabel('خاطرتك').fill('خاطرة كتبتها ثم أغلقت الصفحة');
    // The draft is written shortly after the last keystroke.
    await expect
      .poll(() =>
        page.evaluate(() =>
          Object.keys(localStorage).some((key) => key.startsWith('diwan:draft:')),
        ),
      )
      .toBe(true);

    await page.reload();
    await expect(page.getByTestId('draft-restored')).toBeVisible();
    await expect(page.getByLabel('خاطرتك')).toHaveValue('خاطرة كتبتها ثم أغلقت الصفحة');

    await page.getByRole('button', { name: 'ابدأ من جديد' }).click();
    await expect(page.getByLabel('خاطرتك')).toHaveValue('');
    await expect(page.getByTestId('draft-restored')).toHaveCount(0);

    await page.getByLabel('خاطرتك').fill('خاطرة ستُنشر');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);
    await page.goto('/compose?kind=thought');
    await expect(page.getByLabel('خاطرتك')).toHaveValue('');
    await expect(page.getByTestId('draft-restored')).toHaveCount(0);
  });

  test('a reload straight after typing keeps the last edit', async ({ page }, testInfo) => {
    await signInWithProfile(
      page,
      uniqueEmail(`drq-${testInfo.project.name}`),
      `q${testInfo.project.name.slice(0, 1)}_${Date.now().toString(36)}`,
      'كاتب مستعجل',
    );
    await page.goto('/compose?kind=thought');
    const field = page.getByLabel('خاطرتك');
    // The publish button turns on once the page is interactive.
    await expect(page.getByRole('button', { name: 'انشر', exact: true })).toBeEnabled();

    // Type and read the device's storage in one step, so the save that waits for a pause in
    // typing cannot have run yet.
    const savedBeforeReload = await field.evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      const setValue = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )!.set!;
      setValue.call(textarea, 'آخر ما كتبته قبل الإغلاق مباشرة');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      return Object.keys(localStorage).some((key) => key.startsWith('diwan:draft:'));
    });
    expect(savedBeforeReload).toBe(false);

    await page.reload();
    await expect(page.getByTestId('draft-restored')).toBeVisible();
    await expect(page.getByLabel('خاطرتك')).toHaveValue('آخر ما كتبته قبل الإغلاق مباشرة');
  });
});
