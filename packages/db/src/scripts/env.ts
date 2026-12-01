import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Load the repository's root .env (if present) for command-line scripts.
 * Variables already set in the environment take precedence.
 */
export function loadRootEnv(): void {
  const path = fileURLToPath(new URL('../../../../.env', import.meta.url));
  if (existsSync(path)) process.loadEnvFile(path);
}
