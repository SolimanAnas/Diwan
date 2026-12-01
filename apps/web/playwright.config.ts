import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run the app against the separate test database (TEST_DATABASE_URL),
// which global setup wipes, migrates and seeds. Mail is read from Mailpit.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;
const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? 'postgres://poetry:poetry@localhost:5432/poetry_test';

export default defineConfig({
  testDir: './e2e',
  // Keep run artifacts outside the repository: the dev server watches the whole
  // monorepo, and files appearing in apps/web/test-results trigger rebuilds and
  // page reloads in the middle of tests.
  outputDir: join(tmpdir(), 'poetry-platform-e2e', 'test-results'),
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'ar',
    trace: 'off',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    // CI tests the production build; locally the dev server is fine.
    command: `node scripts/next-with-env.mjs ${process.env.CI ? 'start' : 'dev'} --port ${PORT}`,
    url: `${baseURL}/api/health`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    env: {
      DATABASE_URL: testDatabaseUrl,
      APP_URL: baseURL,
      SMTP_URL: process.env.SMTP_URL ?? 'smtp://localhost:1025',
      // Every test signs in from 127.0.0.1; allow more code requests than real users get.
      AUTH_CODE_REQUESTS_PER_MINUTE: '30',
      // Locally, keep the test server's build cache apart from `pnpm dev`.
      ...(process.env.CI ? {} : { NEXT_DIST_DIR: '.next-e2e' }),
    },
  },
});
