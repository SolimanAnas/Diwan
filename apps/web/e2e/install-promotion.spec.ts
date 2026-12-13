import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

const promotion = 'تطبيق ديوان على هاتفك';
const title = 'من مختارات الشعر العربي';

test('home keeps a compact set of reading links and hides the promotion after install', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getInstalledRelatedApps', {
      value: async () => [{ platform: 'play', id: 'com.example.unrelated' }],
    });
  });
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/');
  const reading = page.getByRole('region', { name: title });
  await expect(reading.locator('a[href^="/poems/"]')).toHaveCount(3);
  await expect(reading.getByRole('link', { name: 'المختارات حسب الموضوع' })).toHaveAttribute(
    'href',
    '/library#topics',
  );
  await expectNoHorizontalOverflow(page);
  const install = reading.getByRole('link', { name: promotion, exact: false });
  await expect(install).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(install).toHaveCount(0);
  await reading.getByRole('link', { name: 'المختارات حسب الموضوع' }).click();
  await page.locator('#topics a[href="/library/topics/zuhd"]').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('الزهد');
  await expect(page.getByRole('link', { name: promotion })).toHaveCount(0);
});

for (const signal of [
  'standalone',
  'Android launcher',
  'Play installation',
  'web installation',
] as const) {
  test(`hides Diwan install promotions with the ${signal} signal`, async ({ page }) => {
    await page.addInitScript((mode) => {
      if (mode === 'standalone') {
        const matchMedia = window.matchMedia.bind(window);
        window.matchMedia = (query) => {
          const result = matchMedia(query);
          if (query.includes('display-mode: standalone')) {
            Object.defineProperty(result, 'matches', { value: true });
          }
          return result;
        };
      } else if (mode === 'Android launcher') {
        Object.defineProperty(document, 'referrer', {
          value: 'android-app://com.diwanlibrary.twa/',
        });
      } else {
        Object.defineProperty(navigator, 'getInstalledRelatedApps', {
          value: async () =>
            mode === 'Play installation'
              ? [{ platform: 'play', id: 'com.diwanlibrary.twa' }]
              : [{ platform: 'webapp', url: location.origin + '/manifest.webmanifest' }],
        });
      }
    }, signal);
    await page.goto('/app');
    // Wait for the shared detection to finish, then verify the two promotion surfaces.
    await expect(page.getByText('التطبيق مثبّت على هذا الجهاز.')).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('region', { name: title })).toBeVisible();
    await expect(page.getByRole('link', { name: promotion, exact: false })).toHaveCount(0);
    await page.goto('/library/topics/zuhd');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('الزهد');
    await expect(page.getByRole('link', { name: promotion })).toHaveCount(0);
  });
}
