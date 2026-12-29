import { expect, type Page } from '@playwright/test';

/** The test server's `CRON_SECRET` (playwright.config.ts). */
export const E2E_CRON_SECRET = 'e2e-cron-secret';

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

/** Delete every message addressed to `email`, so the next code read is fresh. */
export async function clearMailbox(email: string): Promise<void> {
  const query = encodeURIComponent(`to:"${email}"`);
  await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}`, { method: 'DELETE' });
}

/** Poll Mailpit for the sign-in code sent to `email` (call clearMailbox first). */
export async function readSignInCode(email: string): Promise<string> {
  const query = encodeURIComponent(`to:"${email}"`);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await fetch(`${MAILPIT_URL}/api/v1/search?query=${query}&limit=1`);
    if (response.ok) {
      const body = (await response.json()) as { messages?: { Subject: string }[] };
      const match = body.messages?.[0]?.Subject.match(/(\d{6})/u);
      if (match) return match[1]!;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No sign-in code arrived for ${email}`);
}

/** A unique address per test run, so tests never share an account. */
export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** Sign in with an email code; ends on the page the app redirects to. */
export async function signInWithEmail(page: Page, email: string, startPath = '/sign-in') {
  await clearMailbox(email);
  await page.goto(startPath);
  await page.getByLabel('البريد الإلكتروني').fill(email);
  await page.getByRole('button', { name: 'أرسل رمز الدخول' }).click();
  await expect(page.getByLabel('رمز الدخول')).toBeVisible();
  const code = await readSignInCode(email);
  await page.getByLabel('رمز الدخول').fill(code);
  await page.getByRole('button', { name: 'ادخل', exact: true }).click();
}

/**
 * Choose a card-style radio (DuelChoice, level cards). The native radio is visually hidden
 * under the card's artwork, so click the card the way a reader does, then confirm it took.
 */
export async function chooseCard(page: Page, name: RegExp) {
  const radio = page.getByRole('radio', { name });
  await radio.locator('xpath=ancestor::label').click();
  await expect(radio).toBeChecked();
}

/** The page must never scroll sideways (a common RTL layout bug). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Grant a role directly in the test database (the app never lets users set roles). */
export async function setRole(email: string, role: 'user' | 'moderator' | 'admin'): Promise<void> {
  const { createDatabase, schema } = await import('@workspace/db');
  const { eq } = await import('drizzle-orm');
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  const handle = createDatabase(url, { max: 1 });
  try {
    await handle.db.update(schema.users).set({ role }).where(eq(schema.users.email, email));
  } finally {
    await handle.close();
  }
}

/** Change a poem's title directly in the database, as an editor would; returns the old title. */
export async function setPoemTitle(slug: string, titleAr: string | null): Promise<string | null> {
  const { createDatabase, schema } = await import('@workspace/db');
  const { eq } = await import('drizzle-orm');
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  const handle = createDatabase(url, { max: 1 });
  try {
    const [poem] = await handle.db
      .select({ titleAr: schema.poems.titleAr })
      .from(schema.poems)
      .where(eq(schema.poems.slug, slug));
    await handle.db.update(schema.poems).set({ titleAr }).where(eq(schema.poems.slug, slug));
    return poem!.titleAr;
  } finally {
    await handle.close();
  }
}

/** Set (or clear) the date a reader's VIP membership runs until, as the team's vip command does. */
export async function setVipUntil(profileHandle: string, until: Date | null): Promise<void> {
  const { createDatabase, schema } = await import('@workspace/db');
  const { eq } = await import('drizzle-orm');
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  const handle = createDatabase(url, { max: 1 });
  try {
    await handle.db
      .update(schema.profiles)
      .set({ vipUntil: until })
      .where(eq(schema.profiles.handle, profileHandle));
  } finally {
    await handle.close();
  }
}

/** Give a reader an avatar frame directly, as the team's grant command does. */
export async function grantFrame(profileHandle: string, frameKey: string): Promise<void> {
  const { createDatabase, schema } = await import('@workspace/db');
  const { eq } = await import('drizzle-orm');
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  const handle = createDatabase(url, { max: 1 });
  try {
    const [profile] = await handle.db
      .select({ userId: schema.profiles.userId })
      .from(schema.profiles)
      .where(eq(schema.profiles.handle, profileHandle));
    await handle.db
      .insert(schema.userFrames)
      .values({ userId: profile!.userId, frameKey })
      .onConflictDoNothing();
  } finally {
    await handle.close();
  }
}

/** Sign in, and create a profile if this is a new account. */
export async function signInWithProfile(page: Page, email: string, handle: string, name: string) {
  await signInWithEmail(page, email);
  const heading = page.getByRole('heading', { name: 'عرّف بنفسك' });
  await page.waitForURL(/\/(onboarding|u\/)/u);
  if (await heading.isVisible()) {
    await page.getByLabel('الاسم').fill(name);
    await page.getByLabel('المعرّف').fill(handle);
    await page.getByRole('button', { name: 'احفظ وادخل' }).click();
    await page.waitForURL(new RegExp(`/u/${handle}$`, 'u'));
  }
}

/*
 * The results heading inside the page content. React streams a resolved Suspense boundary into a
 * hidden staging container (div#S:n) first and moves it into place with a swap script, so for a
 * moment the id exists twice. Scoping to the live content keeps the assertion exact (one real
 * element, exact text) without matching that staging copy.
 */
export function resultsHeading(page: Page) {
  return page.locator('main#content #results-heading');
}

/**
 * A duel turn by text: open the text box from the bar, type the verse, check it against the
 * library (the preview card shows), and optionally send it.
 */
export async function typeVerse(page: Page, text: string, { send = true } = {}) {
  await page.getByRole('button', { name: 'اكتب بدلًا' }).click();
  await page.getByLabel('نص البيت').fill(text);
  await page.getByRole('button', { name: 'تحقّق من النص' }).click();
  await expect(page.getByTestId('verse-preview')).toBeVisible();
  if (send) await page.getByTestId('voice-send').click();
}
