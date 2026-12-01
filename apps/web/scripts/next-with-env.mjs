// Runs the Next.js CLI with the repository-root .env loaded first, so one .env
// serves every package. Variables already set in the environment win.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

await import('next/dist/bin/next');
