import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';

const runtime = readFileSync(new URL('./fixtures/archive-runtime.mjs', import.meta.url));
const requiredTables = [
  'meta',
  'poets',
  'poems',
  'verses',
  'verses_fts',
  'sources',
  'eras',
  'meters',
];

function archive(version: string, verse: string, tables = requiredTables) {
  const data = JSON.stringify({ version, verse, tables });
  const bytes = gzipSync(data);
  return {
    bytes,
    manifest: {
      version,
      schemaVersion: 1,
      compressedBytes: bytes.length,
      compressedSha256: createHash('sha256').update(bytes).digest('hex'),
      uncompressedBytes: Buffer.byteLength(data),
      counts: { poets: 1, poems: 51, verses: 1 },
    },
  };
}

const first = archive('fixture-1', 'الأرشيف الأول');
const second = archive('fixture-2', 'الأرشيف الثاني');
const missingTable = archive(
  'fixture-2',
  'نسخة ناقصة',
  requiredTables.filter((t) => t !== 'verses_fts'),
);

const editions = [
  {
    name: 'web',
    prefix: '',
    worker: '../../../packages/archive-client/assets/diwan-sqlite-worker.js',
  },
  {
    name: 'pages',
    prefix: '/Diwan',
    worker: '../../pages/public/diwan-sqlite-worker.js',
  },
];

function listen(server: ReturnType<typeof createServer>) {
  return new Promise<string>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Archive fixture server has no TCP address'));
      } else {
        resolve('http://127.0.0.1:' + address.port);
      }
    });
  });
}

async function workerSession(page: Page, prefix: string) {
  const port = await page.evaluateHandle((base) => {
    const worker = new Worker(base + '/diwan-sqlite-worker.js', { type: 'module' });
    let id = 0;
    return {
      call(method: string, params: unknown) {
        return new Promise((resolve, reject) => {
          const request = ++id;
          function cleanup() {
            worker.removeEventListener('message', message);
            worker.removeEventListener('error', error);
          }
          function message(event: MessageEvent) {
            if (event.data.id !== request) return;
            cleanup();
            resolve(event.data);
          }
          function error(event: ErrorEvent) {
            cleanup();
            reject(new Error(event.message));
          }
          worker.addEventListener('message', message);
          worker.addEventListener('error', error);
          worker.postMessage({ id: request, method, params });
        });
      },
      close() {
        worker.terminate();
      },
    };
  }, prefix);
  return {
    call: (method: string, params?: unknown) =>
      port.evaluate((rpc, args) => rpc.call(args.method, args.params), { method, params }),
    close: async () => {
      await port.evaluate((rpc) => rpc.close());
      await port.dispose();
    },
  };
}

test.beforeAll(() => {
  // Exercise the generated Pages asset, not a second source file in the test.
  const prepare = fileURLToPath(new URL('../../pages/scripts/prepare.mjs', import.meta.url));
  execFileSync(process.execPath, [prepare]);
});

for (const edition of editions) {
  test(
    edition.name + ' keeps the offline archive readable until a valid update activates',
    async ({ page, context }) => {
      const { prefix } = edition;
      const worker = readFileSync(new URL(edition.worker, import.meta.url));
      const shellPath = prefix + '/archive/';
      const workerPath = prefix + '/diwan-sqlite-worker.js';
      const runtimePath = prefix + '/sqlite/index.mjs';
      const rangeRequests: (string | undefined)[] = [];
      let update: 'short' | 'full' | 'corrupt' | 'missing-table' = 'short';
      const cut = Math.floor(second.bytes.length / 2);
      const server = createServer((req, res) => {
        const path = req.url;
        if (path === shellPath) {
          // Only the shell and runtime are cached. Archive downloads stay online.
          res.setHeader('Content-Type', 'text/html');
          res.end('<!doctype html><title>Archive fixture</title>');
        } else if (path === prefix + '/archive-test-sw.js') {
          res.setHeader('Content-Type', 'text/javascript');
          res.end(`
          self.addEventListener('install', (event) => event.waitUntil((async () => {
            const cache = await caches.open('archive-shell-fixture');
            await cache.addAll(${JSON.stringify([shellPath, workerPath, runtimePath])});
            await self.skipWaiting();
          })()));
          self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
          self.addEventListener('fetch', (event) => {
            event.respondWith(caches.match(event.request).then((match) => match || fetch(event.request)));
          });
        `);
        } else if (path === workerPath || path === runtimePath) {
          res.setHeader('Content-Type', 'text/javascript');
          res.end(path === workerPath ? worker : runtime);
        } else if (path === '/fixture-1.gz') {
          res.end(first.bytes);
        } else if (path === '/fixture-2.gz') {
          rangeRequests.push(req.headers.range);
          if (update === 'short') {
            res.end(second.bytes.subarray(0, cut));
          } else if (update === 'corrupt') {
            const corrupted = Buffer.from(second.bytes);
            corrupted.writeUInt8(corrupted.readUInt8(cut) ^ 1, cut);
            res.end(corrupted);
          } else if (update === 'missing-table') {
            res.end(missingTable.bytes);
          } else if (req.headers.range === `bytes=${cut}-`) {
            res.writeHead(206, {
              'Content-Range': `bytes ${cut}-${second.bytes.length - 1}/${second.bytes.length}`,
            });
            res.end(second.bytes.subarray(cut));
          } else {
            res.end(second.bytes);
          }
        } else {
          res.writeHead(404).end();
        }
      });

      const origin = await listen(server);
      const checkActive = async (
        session: Awaited<ReturnType<typeof workerSession>>,
        version: string,
        verse: string,
      ) => {
        expect(await session.call('init', { basePath: prefix })).toMatchObject({
          ok: true,
          result: { installed: true, version },
        });
        expect(await session.call('search', {})).toMatchObject({
          ok: true,
          result: { total: 1, hits: [{ sadr: verse }] },
        });
      };
      try {
        await page.goto(origin + shellPath);
        await page.evaluate(async (base) => {
          await navigator.serviceWorker.register(base + '/archive-test-sw.js');
          await navigator.serviceWorker.ready;
          if (!navigator.serviceWorker.controller) {
            await new Promise<void>((resolve) =>
              navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
                once: true,
              }),
            );
          }
          localStorage.setItem('archive-test-saved-poem', 'keep me');
        }, prefix);

        let session = await workerSession(page, prefix);
        expect(await session.call('init', { basePath: prefix })).toMatchObject({
          ok: true,
          result: { installed: false },
        });
        expect(
          await session.call('install', {
            manifest: first.manifest,
            archiveUrl: origin + '/fixture-1.gz',
          }),
        ).toMatchObject({ ok: true, result: { version: first.manifest.version } });
        await session.close();

        await context.setOffline(true);
        await page.reload();
        session = await workerSession(page, prefix);
        await checkActive(session, first.manifest.version, 'الأرشيف الأول');
        const poet = await session.call(
          'poet',
          edition.name === 'pages' ? { slug: 'fixture' } : { slug: 'fixture', page: 2 },
        );
        if (edition.name === 'pages') {
          expect(poet).toMatchObject({ ok: true, result: { poems: expect.any(Array) } });
          expect(poet).toHaveProperty('result.poems.length', 51);
        } else {
          expect(poet).toMatchObject({
            ok: true,
            result: { poems: [{ slug: 'poem-51' }], total: 51, hasMore: false },
          });
        }
        await context.setOffline(false);

        const installSecond = (manifest = second.manifest) =>
          session.call('install', { manifest, archiveUrl: origin + '/fixture-2.gz' });
        update = 'corrupt';
        expect(await installSecond()).toMatchObject({
          ok: false,
          error: expect.stringContaining('SHA-256'),
        });
        await checkActive(session, first.manifest.version, 'الأرشيف الأول');
        const requestsBeforeFutureSchema = rangeRequests.length;
        expect(await installSecond({ ...second.manifest, schemaVersion: 2 })).toMatchObject({
          ok: false,
          error: expect.stringContaining('تحديث التطبيق'),
        });
        expect(rangeRequests).toHaveLength(requestsBeforeFutureSchema);

        update = 'missing-table';
        expect(await installSecond(missingTable.manifest)).toMatchObject({ ok: false });
        await checkActive(session, first.manifest.version, 'الأرشيف الأول');

        update = 'short';
        expect(await installSecond()).toMatchObject({
          ok: false,
          error: expect.stringContaining('حجم'),
        });
        expect(rangeRequests.at(-1)).toBeUndefined();
        await session.close();

        await context.setOffline(true);
        await page.reload();
        session = await workerSession(page, prefix);
        await checkActive(session, first.manifest.version, 'الأرشيف الأول');
        await context.setOffline(false);
        update = 'full';
        expect(await installSecond()).toMatchObject({
          ok: true,
          result: { version: second.manifest.version },
        });
        expect(rangeRequests.at(-1)).toBe(`bytes=${cut}-`);

        await session.close();
        await context.setOffline(true);
        await page.reload();
        session = await workerSession(page, prefix);
        await checkActive(session, second.manifest.version, 'الأرشيف الثاني');
        expect(await session.call('remove')).toMatchObject({ ok: true, result: { removed: true } });
        expect(await session.call('init', { basePath: prefix })).toMatchObject({
          ok: true,
          result: { installed: false },
        });
        expect(await page.evaluate(() => localStorage.getItem('archive-test-saved-poem'))).toBe(
          'keep me',
        );
        await session.close();
      } finally {
        await context.setOffline(false);
        server.close();
        server.closeAllConnections();
      }
    },
  );
}
