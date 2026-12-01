import type { FullConfig } from '@playwright/test';
import { createDatabase } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';

const WARM_UP_PATHS = [
  '/',
  '/sign-in',
  '/onboarding',
  '/library',
  '/about/trust',
  '/about/takedown',
  '/duels',
];

/**
 * The dev server compiles each route on first request. Request the main routes
 * once up front so the first tests do not race the compiler.
 */
async function warmUp(baseURL: string) {
  for (const path of WARM_UP_PATHS) {
    try {
      await fetch(new URL(path, baseURL), {
        redirect: 'manual',
        signal: AbortSignal.timeout(120_000),
      });
    } catch {
      // A slow or failed warm-up only costs time; the tests report real failures.
    }
  }
}

/** Fresh, seeded test database for every end-to-end run, then a warm server. */
export default async function globalSetup(config: FullConfig) {
  const url =
    process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';
  if (!/\/[\w-]*test[\w-]*(\?|$)/u.test(url)) {
    throw new Error(
      `Refusing to reset "${url}": the end-to-end database name must contain "test".`,
    );
  }
  const reset = createDatabase(url, { max: 1 });
  await dropEverything(reset.db);
  await reset.close();
  await runMigrations(url);
  const seed = createDatabase(url, { max: 1 });
  await seedAll(seed.db);
  await seed.close();

  const baseURL = config.projects[0]?.use.baseURL;
  if (baseURL && !process.env.CI) await warmUp(baseURL);
}
