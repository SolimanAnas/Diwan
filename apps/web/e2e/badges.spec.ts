import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, grantFrame, signInWithProfile, uniqueEmail } from './helpers';

test.describe('avatar frames (الأوسمة)', () => {
  test('lists every frame with progress; an earned frame can be worn and shows on the profile', async ({
    page,
  }, testInfo) => {
    const handle = `f${testInfo.project.name.slice(0, 1)}_${Date.now().toString(36)}`;
    await signInWithProfile(
      page,
      uniqueEmail(`frames-${testInfo.project.name}`),
      handle,
      'صاحب الوسام',
    );

    await page.goto('/badges');
    const cards = page.getByTestId('frames').getByRole('listitem');
    await expect(cards).toHaveCount(14);
    await expect(page.getByRole('progressbar')).toHaveCount(9);
    await expect(page.getByRole('button', { name: 'ارتدِه' })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await grantFrame(handle, 'gem');
    await page.reload();
    const gem = page.locator('[data-frame-card="gem"]');
    await gem.getByRole('button', { name: 'ارتدِه' }).click();
    await expect(gem.getByRole('button', { name: 'اخلعه' })).toBeVisible();
    // The header shows the reader's picture in the frame they wear.
    await expect(page.getByTestId('account-avatar').locator('[data-frame="gem"]')).toBeVisible();

    // In the majlis the frame goes around the author's picture on each of their posts.
    await page.goto('/compose?kind=thought');
    await page.getByLabel('خاطرتك').fill('خاطرة صاحب الوسام');
    await page.getByRole('button', { name: 'انشر', exact: true }).click();
    await page.waitForURL(/\/posts\//u);
    await page.goto('/feed?tab=mine');
    await expect(
      page
        .locator('article')
        .filter({ hasText: 'خاطرة صاحب الوسام' })
        .locator('[data-frame="gem"]')
        .first(),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto(`/u/${handle}`);
    await expect(page.getByTestId('profile-frames')).toContainText('جوهرة ديوان');
    await expect(page.locator('main [data-frame="gem"]').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
