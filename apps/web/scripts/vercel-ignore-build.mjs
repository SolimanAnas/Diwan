// Vercel's "Ignored Build Step" for apps/web (see vercel.json).
// Exit 0 skips the deployment; exit 1 builds it.
//
// Production (main) always builds. A preview is skipped when every file that
// changed since the branch's last deployment cannot change the web app:
// documentation, tests, CI configuration and the static edition. Each skipped
// preview is one less deployment kept in Vercel's storage.
import { execFileSync } from 'node:child_process';

const IGNORED = [
  /^docs\//,
  /\.md$/,
  /^\.github\//,
  /^\.claude\//,
  /^apps\/pages\//,
  /^apps\/web\/e2e\//,
  /^apps\/web\/playwright[^/]*\.config\.ts$/,
  /\.test\.tsx?$/,
];

const affectsWebBuild = (file) => !IGNORED.some((pattern) => pattern.test(file));

function decide() {
  if (process.env.VERCEL_ENV === 'production') return 'build: production';

  const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;
  if (!previous) return 'build: first deployment of this branch';

  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  let changed;
  try {
    const root = git('rev-parse', '--show-toplevel');
    changed = git('-C', root, 'diff', '--name-only', previous, 'HEAD').split('\n').filter(Boolean);
  } catch {
    // The shallow clone may not reach the last deployed commit: build to be safe.
    return 'build: last deployed commit not in the clone';
  }

  const relevant = changed.filter(affectsWebBuild);
  if (relevant.length > 0) return `build: ${relevant.length} app file(s) changed`;
  return `skip: only docs, tests or CI changed (${changed.length} file(s))`;
}

const decision = decide();
console.info(`Ignored build step: ${decision}`);
process.exit(decision.startsWith('skip') ? 0 : 1);
