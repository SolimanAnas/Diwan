import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'archive-lifecycle.spec.ts',
  timeout: 30_000,
  forbidOnly: Boolean(process.env.CI),
  use: {
    launchOptions: { executablePath: process.env.ARCHIVE_TEST_CHROMIUM },
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
});
