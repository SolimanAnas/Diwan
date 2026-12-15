import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow } from './helpers';

test('poem actions fit the toolbar on phone, tablet and desktop', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
  await page.goto('/poems/jamil-ala-layta-rayan');
  const toolbar = page.getByTestId('reader-toolbar');
  const actions = toolbar.getByRole('group', { name: 'أدوات القصيدة' });
  const controls = actions.locator('button, a');
  await expect(controls).toHaveCount(4);
  const font = toolbar.getByRole('group', { name: 'حجم خط القراءة' });
  const fontToggle = toolbar.getByTestId('font-size-toggle');
  await expect(font).toBeHidden();

  for (const width of [320, 390, 640, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    const boxes = await controls.evaluateAll((elements) =>
      elements.map((el) => {
        const { top, left, right, height, width } = el.getBoundingClientRect();
        return { top, left, right, height, width, overflow: el.scrollWidth - el.clientWidth };
      }),
    );
    const toolbarBox = (await toolbar.boundingBox())!;
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.overflow).toBeLessThanOrEqual(1);
      expect(box.left).toBeGreaterThan(toolbarBox.x);
      expect(box.right).toBeLessThan(toolbarBox.x + toolbarBox.width);
    }
    expect(new Set(boxes.map(({ top }) => Math.round(top))).size).toBe(1);
    const fontBox = (await fontToggle.boundingBox())!;
    expect(fontBox.width).toBeGreaterThanOrEqual(44);
    expect(fontBox.height).toBeGreaterThanOrEqual(44);
    // RTL positions the font trigger immediately to the left of the actions.
    expect(fontBox.x + fontBox.width).toBeLessThanOrEqual(boxes[3]!.left);
    expect(Math.abs(fontBox.y - boxes[0]!.top)).toBeLessThan(2);
    await expectNoHorizontalOverflow(page);
  }

  await page.setViewportSize({ width: 320, height: 780 });
  const save = actions.getByTestId('favorite-poem');
  await save.click();
  await expect(save).toHaveAttribute('aria-pressed', 'true');
  await actions.getByRole('button', { name: 'شارك' }).click();
  await expect(actions.getByRole('status')).toHaveText('نُسخ الرابط.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    '/poems/jamil-ala-layta-rayan',
  );
  await fontToggle.press('Enter');
  await expect(font).toBeVisible();
  await toolbar.getByTestId('font-increase').click();
  await expect(toolbar.getByTestId('font-scale-value')).toHaveText('١١٠٪');
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press('Escape');
  await expect(font).toBeHidden();
  await expect(fontToggle).toBeFocused();

  // Pointer interaction outside also dismisses the font popover.
  await fontToggle.click();
  await expect(font).toBeVisible();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(font).toBeHidden();

  await actions.getByRole('link', { name: 'تسميع' }).click();
  await expect(page).toHaveURL(/#tasmee$/u);
  await expect(page.locator('#tasmee')).toBeInViewport();
  await actions.getByRole('link', { name: 'التسجيلات' }).click();
  await expect(page).toHaveURL(/#recordings$/u);
  await expect(page.getByRole('link', { name: 'أضف تسجيلك' })).toBeInViewport();
});

test('archive poems lay out the available actions without a recordings button', async ({
  page,
}) => {
  const slug = 'toolbar-archive-fixture';
  await page.route('**/diwan-sqlite-worker.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        self.onmessage = ({ data: { id, method } }) => {
          const result = method === 'init'
            ? { supported: true, installed: true }
            : {
                poem: {
                  uuid: '00000000-0000-4000-8000-000000000001', slug: '${slug}',
                  titleAr: 'قصيدة من الأرشيف', completeness: 'full', sourceTitle: 'أرشيف الشعر العربي الكلاسيكي (scrapper_2)',
                },
                verses: [{ id: 'v1', position: 1, sourceLine: 1, sadr: 'صدر البيت', ajuz: 'عجز البيت' }],
              };
          self.postMessage({ id, ok: true, result });
        };
      `,
    }),
  );
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/poems/' + slug);
  await expect(page.getByText('موثّق في ديوان · الأرشيف الكامل')).toBeVisible();
  await expect(page.getByText('scrapper_2')).toHaveCount(0);
  const actions = page.getByRole('group', { name: 'أدوات القصيدة' });
  await expect(actions.locator('button, a')).toHaveCount(3);
  await expect(actions.getByRole('link', { name: 'التسجيلات' })).toHaveCount(0);
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const rows = await actions
      .locator('button, a')
      .evaluateAll(
        (elements) => new Set(elements.map((el) => el.getBoundingClientRect().top)).size,
      );
    expect(rows).toBe(1);
    await expectNoHorizontalOverflow(page);
  }
});
