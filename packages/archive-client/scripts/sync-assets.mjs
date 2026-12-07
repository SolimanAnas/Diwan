// Copies the archive worker and the SQLite WASM runtime into an app's public/ folder.
//   node ../../packages/archive-client/scripts/sync-assets.mjs <app public dir>
// The files are generated, never edited in the app: the package is the source of truth.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(process.argv[2] ?? '');
if (!process.argv[2]) {
  console.error('Usage: sync-assets.mjs <app public dir>');
  process.exit(1);
}

const wasmPkg = dirname(
  createRequire(join(here, 'package.json')).resolve('@sqlite.org/sqlite-wasm/package.json'),
);
const wasmDist = join(wasmPkg, 'dist');
mkdirSync(join(target, 'sqlite'), { recursive: true });
cpSync(
  join(here, '..', 'assets', 'diwan-sqlite-worker.js'),
  join(target, 'diwan-sqlite-worker.js'),
);
for (const file of ['index.mjs', 'sqlite3.wasm', 'sqlite3-opfs-async-proxy.js']) {
  const from = join(wasmDist, file);
  if (!existsSync(from)) throw new Error(`Missing ${from}. Run pnpm install.`);
  cpSync(from, join(target, 'sqlite', file));
}
