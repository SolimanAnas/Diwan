import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

const promotion = 'تطبيق ديوان على هاتفك';

test('home puts all three main links in one RTL row and hides the promotion after install', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getInstalledRelatedApps', {
      value: async () => [{ platform: 'play', id: 'com.example.unrelated' }],
    });
  });
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/');
  const cards = page.locator('.door-cards:visible');
  const primary = cards.locator('.door-primary > a');
  await expect(primary).toHaveCount(3);
  await expect(primary.locator('.door-title')).toHaveText([
    'دواوين الشعر',
    'مجلس الشعر',
    'درر شعرية',
  ]);
  for (const [i, href] of ['/library', '/feed', '/library#topics'].entries()) {
    await expect(primary.nth(i)).toHaveAttribute('href', href);
  }
  await expect(cards.getByRole('link', { name: /ميدانُ السجال/u })).toHaveAttribute(
    'href',
    '/duels',
  );
  await expect(page.getByRole('heading', { name: 'من مختارات الشعر العربي' })).toHaveCount(0);
  for (const width of [320, 390, 1120]) {
    await page.setViewportSize({ width, height: 780 });
    const boxes = await primary.evaluateAll((links) =>
      links.map((link) => {
        const { x, y, height } = link.getBoundingClientRect();
        return { x, y, height };
      }),
    );
    expect(new Set(boxes.map(({ y }) => y)).size).toBe(1);
    expect(boxes[0]!.x).toBeGreaterThan(boxes[1]!.x);
    expect(boxes[1]!.x).toBeGreaterThan(boxes[2]!.x);
    expect(boxes.every(({ height }) => height >= 44)).toBe(true);
    await expectNoHorizontalOverflow(page);
  }
  const install = page.getByRole('link', { name: promotion, exact: false });
  await expect(install).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(install).toHaveCount(0);
  await cards.getByRole('link', { name: /درر شعرية/u }).click();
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
    await expect(
      page.locator('.door-cards:visible').getByRole('link', { name: /درر شعرية/u }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: promotion, exact: false })).toHaveCount(0);
    await page.goto('/library/topics/zuhd');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('الزهد');
    await expect(page.getByRole('link', { name: promotion })).toHaveCount(0);
  });
}
