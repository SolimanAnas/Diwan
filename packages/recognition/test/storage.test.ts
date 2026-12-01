import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { LocalDiskStorage, audioStorageFromEnv } from '../src';

const root = await mkdtemp(join(tmpdir(), 'audio-test-'));
afterAll(() => rm(root, { recursive: true, force: true }));

describe('LocalDiskStorage', () => {
  const storage = new LocalDiskStorage(root);

  it('stores, reads and deletes private files', async () => {
    const key = 'duel/abc/clip-1.webm';
    await storage.put(key, new Uint8Array([1, 2, 3]));
    expect(await storage.get(key)).toEqual(new Uint8Array([1, 2, 3]));
    expect((await stat(join(root, 'duel', 'abc', 'clip-1.webm'))).mode & 0o777).toBe(0o600);
    await storage.delete(key);
    await storage.delete(key);
    expect(await storage.get(key)).toBeNull();
  });

  it('never overwrites an existing clip', async () => {
    await storage.put('x/one.webm', new Uint8Array([1]));
    await expect(storage.put('x/one.webm', new Uint8Array([2]))).rejects.toThrow();
  });

  it.each([
    '../escape.webm',
    'a/../../b.webm',
    '/abs.webm',
    'UPPER.webm',
    'no-extension',
    'a//b.ogg',
  ])('rejects the key %s', async (key) => {
    await expect(storage.put(key, new Uint8Array([1]))).rejects.toThrow(/Invalid storage key/);
  });
});

describe('audioStorageFromEnv', () => {
  it('uses the configured absolute directory', () => {
    expect(audioStorageFromEnv({ AUDIO_STORAGE_DIR: root }).root).toBe(root);
    expect(() => audioStorageFromEnv({ AUDIO_STORAGE_DIR: 'relative/dir' })).toThrow(/absolute/);
  });

  it('defaults to the temp directory outside production only', () => {
    expect(audioStorageFromEnv({ NODE_ENV: 'development' }).root.startsWith(tmpdir())).toBe(true);
    expect(() => audioStorageFromEnv({ NODE_ENV: 'production' })).toThrow(/required/);
  });
});
