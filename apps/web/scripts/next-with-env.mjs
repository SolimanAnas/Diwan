// Runs the Next.js CLI with the repository-root .env loaded first, so one .env
// serves every package. Variables already set in the environment win.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

// The offline-archive worker and SQLite WASM runtime are generated from
// packages/archive-client into public/ (git-ignored), so dev, build and the
// end-to-end server always serve the package's current copy.
if (['dev', 'build'].includes(process.argv[2] ?? '')) {
  const { execFileSync } = await import('node:child_process');
  const script = fileURLToPath(
    new URL('../../../packages/archive-client/scripts/sync-assets.mjs', import.meta.url),
  );
  execFileSync(process.execPath, [script, fileURLToPath(new URL('../public', import.meta.url))], {
    stdio: 'inherit',
  });
}

await import('next/dist/bin/next');
