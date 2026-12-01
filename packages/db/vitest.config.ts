import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Make TEST_DATABASE_URL from the root .env available to integration tests.
const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  test: {
    // Integration tests share one database; keep files sequential.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
