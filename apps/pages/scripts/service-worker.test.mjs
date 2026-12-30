import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

test('the generated Pages worker retires only obsolete Diwan shells', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'diwan-pages-sw-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  mkdirSync(join(root, 'scripts'));
  mkdirSync(join(root, 'out'));
  writeFileSync(join(root, 'out', 'index.html'), '<h1>Diwan</h1>');
  const generator = join(root, 'scripts', 'service-worker.mjs');
  copyFileSync(new URL('./service-worker.mjs', import.meta.url), generator);
  execFileSync(process.execPath, [generator], {
    env: { ...process.env, PAGES_BASE_PATH: '/Diwan' },
  });

  const handlers = new Map();
  let current;
  let claimed = false;
  const retired = ['diwan-library-012345abcdef', 'diwan-library-abcdef012345'];
  const preserved = [
    'diwan-runtime',
    'diwan-library-downloads',
    'diwan-library-123',
    'zad-muslim-v249',
    'quran-offline-books-v1',
    'audio-cache-v1',
    'push-ctx-v1',
    'dcas-cpg-v8.3',
    'smartcare-abcd',
  ];
  const cacheNames = new Set([...retired, ...preserved]);
  const deleted = [];

  runInNewContext(readFileSync(join(root, 'out', 'sw.js'), 'utf8'), {
    self: {
      addEventListener: (type, handler) => handlers.set(type, handler),
      skipWaiting: async () => {},
      clients: {
        claim: async () => {
          claimed = true;
        },
      },
    },
    caches: {
      open: async (name) => {
        current = name;
        cacheNames.add(name);
        return {
          addAll: async (urls) => assert.deepEqual(Array.from(urls), ['/Diwan/']),
        };
      },
      keys: async () => [...cacheNames],
      delete: async (name) => {
        deleted.push(name);
        return cacheNames.delete(name);
      },
    },
  });

  async function dispatch(type) {
    const handler = handlers.get(type);
    assert.ok(handler, `expected a ${type} handler`);
    let pending;
    handler({
      waitUntil: (promise) => {
        pending = promise;
      },
    });
    assert.ok(pending, `${type} must wait on the cache operation`);
    await pending;
  }

  await dispatch('install');
  assert.match(current, /^diwan-library-[0-9a-f]{12}$/);
  await dispatch('activate');
  assert.deepEqual(deleted.sort(), retired.sort());
  assert.deepEqual([...cacheNames].sort(), [...preserved, current].sort());
  assert.equal(claimed, true);
});

test('the shell version follows the contents, not the build id', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'diwan-pages-sw-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ['scripts', 'out', '.next']) mkdirSync(join(root, dir));
  const generator = join(root, 'scripts', 'service-worker.mjs');
  copyFileSync(new URL('./service-worker.mjs', import.meta.url), generator);

  const versionOf = (html, buildId) => {
    writeFileSync(join(root, '.next', 'BUILD_ID'), buildId);
    writeFileSync(join(root, 'out', 'index.html'), `${html}<!-- ${buildId} -->`);
    execFileSync(process.execPath, [generator], {
      env: { ...process.env, PAGES_BASE_PATH: '/Diwan' },
    });
    return /diwan-library-[0-9a-f]{12}/.exec(readFileSync(join(root, 'out', 'sw.js'), 'utf8'))[0];
  };
  const first = versionOf('<h1>one</h1>', 'build-aaa');
  assert.equal(versionOf('<h1>one</h1>', 'build-bbb'), first);
  assert.notEqual(versionOf('<h1>two</h1>', 'build-bbb'), first);
});
