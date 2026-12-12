// Copies the brand icons, favicon, and offline archive assets into apps/pages/public.
import { cpSync, mkdirSync } from 'node:fs';

const from = new URL('../../web/public/brand/', import.meta.url);
const to = new URL('../public/brand/', import.meta.url);
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true });
cpSync(
  new URL('../../web/public/favicon.ico', import.meta.url),
  new URL('../public/favicon.ico', import.meta.url),
);

// Deploy the same worker as the web edition instead of maintaining a second copy.
cpSync(
  new URL('../../../packages/archive-client/assets/diwan-sqlite-worker.js', import.meta.url),
  new URL('../public/diwan-sqlite-worker.js', import.meta.url),
);

const sqliteFrom = new URL('../node_modules/@sqlite.org/sqlite-wasm/dist/', import.meta.url);
const sqliteTo = new URL('../public/sqlite/', import.meta.url);
mkdirSync(sqliteTo, { recursive: true });
for (const file of ['index.mjs', 'sqlite3.wasm', 'sqlite3-opfs-async-proxy.js']) {
  cpSync(new URL(file, sqliteFrom), new URL(file, sqliteTo));
}
