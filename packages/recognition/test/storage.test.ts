import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { LocalDiskStorage, S3AudioStorage, audioStorageFromEnv } from '../src';

const root = await mkdtemp(join(tmpdir(), 'audio-test-'));
afterAll(() => rm(root, { recursive: true, force: true }));

describe('LocalDiskStorage', () => {
  const storage = new LocalDiskStorage(root);

  it('stores, reads and deletes private files', async () => {
    const key = 'duel/abc/clip-1.webm';
    await storage.put(key, new Uint8Array([1, 2, 3]));
    expect(await storage.get(key)).toEqual(new Uint8Array([1, 2, 3]));
    // Windows has no POSIX permission bits, so the private mode is only checkable elsewhere.
    if (process.platform !== 'win32') {
      expect((await stat(join(root, 'duel', 'abc', 'clip-1.webm'))).mode & 0o777).toBe(0o600);
    }
    await storage.delete(key);
    await storage.delete(key);
    expect(await storage.get(key)).toBeNull();
  });

  it('survives a restart: a new instance on the same directory reads earlier clips', async () => {
    await storage.put('restart/clip.webm', new Uint8Array([7, 7]));
    expect(await new LocalDiskStorage(root).get('restart/clip.webm')).toEqual(
      new Uint8Array([7, 7]),
    );
  });

  it('does not survive a redeploy onto a fresh directory (no persistent volume)', async () => {
    await storage.put('redeploy/clip.webm', new Uint8Array([9]));
    const fresh = await mkdtemp(join(tmpdir(), 'audio-fresh-'));
    try {
      expect(await new LocalDiskStorage(fresh).get('redeploy/clip.webm')).toBeNull();
    } finally {
      await rm(fresh, { recursive: true, force: true });
    }
  });

  it('checks that it can write, read back and delete, and says it is not durable or shared', async () => {
    await expect(storage.check()).resolves.toBeUndefined();
    expect(storage.durableAndShared).toBe(false);
    // A storage root that cannot hold directories (here: a plain file).
    const notADirectory = join(root, 'not-a-directory');
    await writeFile(notADirectory, 'x');
    await expect(new LocalDiskStorage(notADirectory).check()).rejects.toThrow();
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
    const s = audioStorageFromEnv({ AUDIO_STORAGE_DIR: root });
    expect(s).toBeInstanceOf(LocalDiskStorage);
    expect((s as LocalDiskStorage).root).toBe(root);
    expect(() => audioStorageFromEnv({ AUDIO_STORAGE_DIR: 'relative/dir' })).toThrow(/absolute/);
  });

  it('defaults to the temp directory outside production only', () => {
    const dev = audioStorageFromEnv({ NODE_ENV: 'development' });
    expect(dev).toBeInstanceOf(LocalDiskStorage);
    expect((dev as LocalDiskStorage).root.startsWith(tmpdir())).toBe(true);
    expect(() => audioStorageFromEnv({ NODE_ENV: 'production' })).toThrow(/required/);
  });

  it('uses S3AudioStorage when AUDIO_S3_* variables are configured', () => {
    const s3 = audioStorageFromEnv({
      NODE_ENV: 'production',
      AUDIO_S3_ENDPOINT: 'https://s3.example.test',
      AUDIO_S3_BUCKET: 'diwan-audio',
      AUDIO_S3_ACCESS_KEY_ID: 'key',
      AUDIO_S3_SECRET_ACCESS_KEY: 'secret',
    });
    expect(s3).toBeInstanceOf(S3AudioStorage);
    expect(s3.durableAndShared).toBe(true);
  });
});

describe('S3AudioStorage', () => {
  it('signs requests, enforces non-overwrite, and handles 404s', async () => {
    const store = new Map<string, Uint8Array>();
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? new URL(input) : new URL(input.toString());
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=key\//);
      const key = url.pathname;
      if (init?.method === 'PUT') {
        if (headers['if-none-match'] === '*' && store.has(key)) {
          return new Response(null, { status: 412 });
        }
        // The body may be an ArrayBuffer or a view; copy it into a Uint8Array either way.
        const body = init.body as ArrayBuffer | ArrayBufferView;
        store.set(
          key,
          ArrayBuffer.isView(body)
            ? new Uint8Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength))
            : new Uint8Array(body),
        );
        return new Response(null, { status: 200 });
      }
      if (init?.method === 'GET') {
        const val = store.get(key);
        return val
          ? new Response(Buffer.from(val.buffer, val.byteOffset, val.byteLength), { status: 200 })
          : new Response(null, { status: 404 });
      }
      if (init?.method === 'DELETE') {
        const existed = store.delete(key);
        return new Response(null, { status: existed ? 204 : 404 });
      }
      return new Response(null, { status: 405 });
    };

    const s3 = new S3AudioStorage({
      endpoint: 'https://s3.example.test',
      bucket: 'diwan-audio',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      fetchImpl: mockFetch,
    });

    await expect(s3.check()).resolves.toBeUndefined();
    await s3.put('duel/1/clip.webm', new Uint8Array([4, 5]));
    expect(await s3.get('duel/1/clip.webm')).toEqual(new Uint8Array([4, 5]));
    await expect(s3.put('duel/1/clip.webm', new Uint8Array([6]))).rejects.toThrow(/412/);
    await s3.delete('duel/1/clip.webm');
    expect(await s3.get('duel/1/clip.webm')).toBeNull();
  });
});
