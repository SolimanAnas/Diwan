import { expect, test } from '@playwright/test';

test('pages send the policy, and work within the stricter one being trialled', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.warn(`csp-violation ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  const violations: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('csp-violation')) violations.push(message.text());
  });

  for (const path of [
    '/',
    '/library',
    '/poets/al-mutanabbi',
    '/feed',
    '/duels',
    '/daily',
    '/matun',
    '/sign-in',
    '/offline',
  ]) {
    const response = await page.goto(path);
    const headers = response!.headers();
    expect(headers['content-security-policy']).toContain("object-src 'none'");
    expect(headers['content-security-policy-report-only']).toContain("script-src 'self'");
    await page.waitForLoadState('networkidle').catch(() => undefined);
  }
  expect(violations).toEqual([]);

  // The listener does hear violations: a script from another site is one.
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.src = 'https://scripts.invalid/x.js';
    document.head.append(script);
  });
  await expect.poll(() => violations.join()).toContain('scripts.invalid');
});
