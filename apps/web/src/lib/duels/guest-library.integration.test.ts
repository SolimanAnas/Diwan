import { createDatabase, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as GuestLibrary from './guest-library';

/*
 * The signed-out duel's server side against a real Postgres, in its own database (the test
 * database name + "_guest") so it never races the other suites.
 */
const baseUrl = process.env.TEST_DATABASE_URL;

function guestDatabaseUrl(url: string) {
  const parsed = new URL(url);
  const name = parsed.pathname.slice(1);
  parsed.pathname = `/${name}_guest`;
  return { url: parsed.toString(), name: `${name}_guest` };
}

const QIFA = 'قفا نبك من ذكرى حبيب ومنزل *** بسقط اللوى بين الدخول فحومل';
const ORIGINAL = 'سأكتب في المساء قصيدة للنخيل *** وأهدي الحروف إلى صديقي الجميل';

describe.skipIf(!baseUrl)('guest duel library (integration)', () => {
  let handle: DatabaseHandle;
  let guest: typeof GuestLibrary;

  beforeAll(async () => {
    const target = guestDatabaseUrl(baseUrl!);
    const admin = createDatabase(baseUrl!, { max: 1 });
    const exists = await admin.db.execute(
      sql`SELECT 1 FROM pg_database WHERE datname = ${target.name}`,
    );
    if (exists.length === 0) {
      await admin.db.execute(sql.raw(`CREATE DATABASE "${target.name}"`));
    }
    await admin.close();

    const reset = createDatabase(target.url, { max: 1 });
    await dropEverything(reset.db);
    await reset.close();
    await runMigrations(target.url);
    handle = createDatabase(target.url, { max: 2 });
    await seedAll(handle.db);

    Object.assign(process.env, {
      DATABASE_URL: target.url,
      APP_URL: 'http://localhost:3999',
      BETTER_AUTH_SECRET: 'integration-test-secret-integration-test-secret',
      SPEECH_PROVIDER: 'mock',
    });
    guest = await import('./guest-library');
  }, 90_000);

  afterAll(async () => {
    delete process.env.VERCEL;
    await handle?.close();
  });

  it('answers from the whole verified library, at the required letter, never repeating', async () => {
    const first = await guest.guestBotReply('ل', [], 'medium');
    expect(first.verse?.firstLetter).toBe('ل');
    expect(first.verse?.recognition).toBe('verified');
    expect(first.verse?.source).toBe('library');
    expect(first.ref?.poemSlug).toBeTruthy();

    const used = first.verse!.keys;
    for (let i = 0; i < 5; i++) {
      const next = await guest.guestBotReply('ل', used, 'hard');
      expect(next.verse?.keys.some((key) => used.includes(key))).toBe(false);
    }
  });

  it('identifies a typed library verse and leaves an original one unsourced', async () => {
    const known = await guest.guestCheck(QIFA);
    expect(known.verse.recognition).toBe('verified');
    expect(known.verse.lastLetter).toBe('ل');
    expect(known.library?.verseId).toBe(known.verse.verseId);
    expect(known.library?.poemSlug).toBeTruthy();

    const original = await guest.guestCheck(ORIGINAL);
    expect(original.verse.recognition).toBe('none');
    expect(original.verse.verseId).toBeNull();
    expect(original.library).toBeNull();
  });

  it('checks what the browser sends', () => {
    expect(guest.checkableText('قفا نبك')).toBe(true);
    expect(guest.checkableText('hello')).toBe(false);
    expect(guest.checkableText('ق'.repeat(1000))).toBe(false);
    expect(guest.checkableText(42)).toBe(false);
    expect(guest.parseUsedKeys(['verse:1', 'text:ab'])).toEqual(['verse:1', 'text:ab']);
    expect(guest.parseUsedKeys(Array.from({ length: 401 }, () => 'x'))).toBeNull();
    expect(guest.parseUsedKeys([1])).toBeNull();
    expect(guest.parseBotLevel('hard')).toBe('hard');
    expect(guest.parseBotLevel('expert')).toBeNull();
  });

  it('limits each visitor by address on Vercel, and speech for everyone together elsewhere', async () => {
    const headers = new Headers({ 'x-vercel-forwarded-for': '203.0.113.7' });
    const { perMinute } = guest.GUEST_LIMITS.transcribe;

    // No trusted address: speech requests share one allowance, whatever address is claimed.
    const shared = await Promise.all(
      Array.from({ length: 60 }, (_, i) =>
        guest.guestCallAllowed(
          'transcribe',
          new Headers({ 'x-vercel-forwarded-for': `203.0.113.${i}` }),
        ),
      ),
    );
    expect(shared.filter(Boolean)).toHaveLength(30);
    expect(await guest.guestCallAllowed('check', headers)).toBe(true);

    process.env.VERCEL = '1';
    for (let i = 0; i < perMinute; i++) {
      expect(await guest.guestCallAllowed('transcribe', headers)).toBe(true);
    }
    expect(await guest.guestCallAllowed('transcribe', headers)).toBe(false);
    // Another visitor, and another kind of call, keep their own counts.
    const other = new Headers({ 'x-vercel-forwarded-for': '203.0.113.8' });
    expect(await guest.guestCallAllowed('transcribe', other)).toBe(true);
    expect(await guest.guestCallAllowed('bot', headers)).toBe(true);
    delete process.env.VERCEL;
  });
});
