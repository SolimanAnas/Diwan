import { expect, test, type Page } from '@playwright/test';
import { signInWithEmail, uniqueEmail } from './helpers';

/*
 * The sign-in page and onboarding send people on to a `next` address. It must only ever be a path
 * on this site: an external address there turns the login page into a phishing redirect.
 */
const EVIL_HOST = 'evil.example';

// Each one is a way to write "go to evil.example" that a naive "starts with /" check lets through.
const HOSTILE_NEXT = [
  `https://${EVIL_HOST}/phish`,
  `//${EVIL_HOST}/phish`,
  `/\\${EVIL_HOST}/phish`,
  `/\t/${EVIL_HOST}/phish`, // browsers strip the tab, leaving //evil.example
  `/\r\n/${EVIL_HOST}/phish`,
  `javascript:alert(document.domain)`,
  `/\\/${EVIL_HOST}`,
];

// Percent-encoded text is inert: the browser does not decode %09 in a path, so this is just an
// unknown page on this site (a 404), not a way off it.
const INERT_ENCODED = `/%09/${EVIL_HOST}/phish`;

const signInUrl = (next: string) => `/sign-in?next=${encodeURIComponent(next)}`;

/** Record (and refuse) any request that leaves for the hostile host. */
async function trapEvilHost(page: Page) {
  const hits: string[] = [];
  await page.route(
    (url) => url.hostname === EVIL_HOST,
    (route) => {
      hits.push(route.request().url());
      return route.abort();
    },
  );
  return hits;
}

function expectOnSite(page: Page, baseURL: string | undefined, hits: string[]) {
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  expect(hits).toEqual([]);
}

test.describe.configure({ mode: 'serial' });

test.describe('sign-in "next" cannot leave the site', () => {
  let email: string;
  let handle: string;

  test.beforeAll(async ({ browser, baseURL }, testInfo) => {
    // One reader with a profile, so sign-in ends on a page of ours without a form to fill.
    email = uniqueEmail(`redirect-${testInfo.project.name}`);
    handle = `o${testInfo.project.name.slice(0, 1)}_${Date.now().toString(36)}`;
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await signInWithEmail(page, email);
    await page.getByLabel('الاسم').fill('قارئ التحويل');
    await page.getByLabel('المعرّف').fill(handle);
    await page.getByRole('button', { name: 'احفظ وادخل' }).click();
    await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
    await context.close();
  });

  test('control: a path on this site is honoured', async ({ page, baseURL }) => {
    const hits = await trapEvilHost(page);
    await signInWithEmail(page, email, signInUrl('/library'));
    await expect(page).toHaveURL(/\/library$/u);
    expectOnSite(page, baseURL, hits);
  });

  for (const next of HOSTILE_NEXT) {
    test(`signing in with next=${JSON.stringify(next)} stays on this site`, async ({
      page,
      baseURL,
    }) => {
      const hits = await trapEvilHost(page);
      await signInWithEmail(page, email, signInUrl(next));
      // Existing readers go straight to their profile when `next` is refused.
      await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
      expectOnSite(page, baseURL, hits);
    });

    test(`an already signed-in visitor opening next=${JSON.stringify(next)} stays on this site`, async ({
      page,
      baseURL,
    }) => {
      const hits = await trapEvilHost(page);
      await signInWithEmail(page, email); // sign in first, without a next
      await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
      await page.goto(signInUrl(next));
      await expect(page).toHaveURL(new RegExp(`/u/${handle}$`, 'u'));
      expectOnSite(page, baseURL, hits);
    });
  }

  test('percent-encoded text in next stays on this site', async ({ page, baseURL }) => {
    const hits = await trapEvilHost(page);
    await signInWithEmail(page, email, signInUrl(INERT_ENCODED));
    // Sign-in has finished once the page leaves /sign-in (wherever it lands). `networkidle`
    // never settles on the production server in CI, so don't wait for it.
    await page.waitForURL((url) => url.pathname !== '/sign-in');
    expectOnSite(page, baseURL, hits);
  });
});
