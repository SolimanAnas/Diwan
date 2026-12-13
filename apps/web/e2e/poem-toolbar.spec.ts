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

  for (const width of [320, 390, 640, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    const boxes = await controls.evaluateAll((elements) =>
      elements.map((el) => {
        const { top, bottom, left, right, height } = el.getBoundingClientRect();
        return { top, bottom, left, right, height, overflow: el.scrollWidth - el.clientWidth };
      }),
    );
    const toolbarBox = (await toolbar.boundingBox())!;
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.overflow).toBeLessThanOrEqual(1);
      expect(box.left).toBeGreaterThan(toolbarBox.x);
      expect(box.right).toBeLessThan(toolbarBox.x + toolbarBox.width);
    }
    expect(new Set(boxes.map(({ top }) => Math.round(top))).size).toBe(width < 640 ? 2 : 1);
    const fontBox = (await font.boundingBox())!;
    if (width >= 768) {
      // RTL positions the font controls to the left of the action group.
      expect(fontBox.x + fontBox.width).toBeLessThanOrEqual(boxes[3]!.left);
      expect(Math.abs(fontBox.y - boxes[0]!.top)).toBeLessThan(2);
    } else {
      expect(fontBox.y).toBeGreaterThanOrEqual(Math.max(...boxes.map(({ bottom }) => bottom)));
    }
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
  await toolbar.getByTestId('font-increase').click();
  await expect(toolbar.getByTestId('font-scale-value')).toHaveText('١١٠٪');
  await expectNoHorizontalOverflow(page);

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
                  titleAr: 'قصيدة من الأرشيف', completeness: 'full', sourceTitle: 'الأرشيف',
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
  const actions = page.getByRole('group', { name: 'أدوات القصيدة' });
  await expect(actions.locator('button, a')).toHaveCount(3);
  await expect(actions.getByRole('link', { name: 'التسجيلات' })).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  const rows = await actions
    .locator('button, a')
    .evaluateAll((elements) => new Set(elements.map((el) => el.getBoundingClientRect().top)).size);
  expect(rows).toBe(1);
  await expectNoHorizontalOverflow(page);
});
