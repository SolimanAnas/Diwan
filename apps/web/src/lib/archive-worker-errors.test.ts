import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const worker = '../../../../packages/archive-client/assets/diwan-sqlite-worker.js';

async function failInstall(worker: string, error: Error) {
  const replies: unknown[] = [];
  const context: {
    Error: ErrorConstructor;
    postMessage: (reply: unknown) => void;
    handleInstall?: () => Promise<never>;
    ensureRuntime?: () => Promise<void>;
    openActiveDbIfPresent?: () => Promise<null>;
    onmessage?: (message: { data: { id: number; method: string } }) => Promise<void>;
  } = {
    Error,
    postMessage(reply) {
      replies.push(reply);
    },
  };
  runInNewContext(readFileSync(new URL(worker, import.meta.url), 'utf8'), context);
  context.ensureRuntime = async () => {};
  context.openActiveDbIfPresent = async () => null;
  context.handleInstall = async () => {
    throw error;
  };
  if (!context.onmessage) throw new Error('Worker did not register a message handler');
  await context.onmessage({ data: { id: 1, method: 'install' } });
  return replies;
}

describe('shared archive worker', () => {
  it.each([
    Object.assign(new Error('An operation failed'), { name: 'QuotaExceededError' }),
    Object.assign(new Error('Writing archive'), { code: 'ENOSPC' }),
    Object.assign(new Error('SQLite write failed'), { resultCode: 13 }),
    new Error('database or disk is full'),
  ])('gives an Arabic recovery message when installation runs out of space', async (error) => {
    expect(await failInstall(worker, error)).toEqual([
      {
        id: 1,
        ok: false,
        error:
          'المساحة التخزينية غير كافية لإكمال تنزيل الأرشيف أو تحديثه. حرّر بعض المساحة ثم أعد المحاولة.',
      },
    ]);
  });

  it('does not label a checksum or network failure as low storage', async () => {
    for (const message of ['فشل التحقق من سلامة الملف المحمّل (SHA-256).', 'Failed to fetch']) {
      expect(await failInstall(worker, new Error(message))).toEqual([
        { id: 1, ok: false, error: message },
      ]);
    }
  });
});

it('reports a lock as temporary contention in Arabic', async () => {
  const error = Object.assign(new Error('createSyncAccessHandle: another open Access Handle'), {
    name: 'NoModificationAllowedError',
  });
  expect(await failInstall(worker, error)).toEqual([
    { id: 1, ok: false, code: 'archive-busy', error: expect.stringContaining('نافذة أخرى') },
  ]);
});
