import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything } from '@workspace/db/seed';
import { eq, like, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as FixedWindow from './fixed-window';

// Sending real mail is not the point here; the hook and the handler around it are real.
const sendSignInCode = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('./email', () => ({ sendSignInCode }));

/*
 * The per-email sign-in-code limit, exercised through the real Better Auth handler and its
 * before-hook against a real Postgres (own database: the test database name + "_authlimit").
 */
const baseUrl = process.env.TEST_DATABASE_URL;
const LIMIT = 5;
const ORIGIN = 'http://localhost:3999';
const HOUR = 60 * 60 * 1000;

describe.skipIf(!baseUrl)('sign-in code limit per email (integration)', () => {
  let handle: DatabaseHandle;
  let fixedWindow: typeof FixedWindow;
  let handler: (request: Request) => Promise<Response>;

  const requestCode = (email: string) =>
    handler(
      new Request(`${ORIGIN}/api/auth/email-otp/send-verification-otp`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ email, type: 'sign-in' }),
      }),
    );

  const statuses = async (emails: string[]) =>
    (await Promise.all(emails.map(requestCode))).map((response) => response.status);

  /** A fresh address per test, so a test never inherits another's counter. */
  let seq = 0;
  const unique = (host = 'example.test') => `reader${Date.now()}x${(seq += 1)}@${host}`;

  beforeAll(async () => {
    const parsed = new URL(baseUrl!);
    const name = `${parsed.pathname.slice(1)}_authlimit`;
    parsed.pathname = `/${name}`;
    const admin = createDatabase(baseUrl!, { max: 1 });
    const exists = await admin.db.execute(sql`SELECT 1 FROM pg_database WHERE datname = ${name}`);
    if (exists.length === 0) await admin.db.execute(sql.raw(`CREATE DATABASE "${name}"`));
    await admin.close();
    const reset = createDatabase(parsed.toString(), { max: 1 });
    await dropEverything(reset.db);
    await reset.close();
    await runMigrations(parsed.toString());
    handle = createDatabase(parsed.toString(), { max: 4 });

    Object.assign(process.env, {
      DATABASE_URL: parsed.toString(),
      APP_URL: ORIGIN,
      BETTER_AUTH_SECRET: 'integration-test-secret-integration-test-secret',
      AUTH_CODE_REQUESTS_PER_EMAIL_PER_HOUR: String(LIMIT),
      // The per-IP rule is not under test; keep it out of the way.
      AUTH_CODE_REQUESTS_PER_MINUTE: '100',
    });
    const { getAuth } = await import('./auth');
    handler = (request) => getAuth().handler(request);
    fixedWindow = await import('./fixed-window');
  }, 90_000);

  beforeEach(async () => {
    sendSignInCode.mockClear();
    await handle.db.delete(schema.rateLimits).where(like(schema.rateLimits.key, 'email-otp:%'));
  });

  afterAll(async () => {
    await handle?.close();
  });

  it('accepts five requests for one address, then rejects the sixth and sends no mail for it', async () => {
    const email = unique();
    for (let i = 0; i < LIMIT; i += 1) expect((await requestCode(email)).status).toBe(200);
    expect(sendSignInCode).toHaveBeenCalledTimes(LIMIT);

    const refused = await requestCode(email);
    expect(refused.status).toBe(429);
    expect(((await refused.json()) as { code?: string }).code).toBe('EMAIL_RATE_LIMITED');
    expect((await requestCode(email)).status).toBe(429);
    expect(sendSignInCode).toHaveBeenCalledTimes(LIMIT);
  });

  it('counts an address the same whatever its letter case', async () => {
    const base = unique();
    const [name, host] = base.split('@') as [string, string];
    const variants = [
      base,
      base.toUpperCase(),
      `${name[0]!.toUpperCase()}${name.slice(1)}@${host}`,
      `${name}@${host.toUpperCase()}`,
      base,
    ];
    for (const variant of variants) expect((await requestCode(variant)).status).toBe(200);
    expect((await requestCode(base.toUpperCase())).status).toBe(429);
    expect((await requestCode(base)).status).toBe(429);
  });

  it('shares one counter between aliases of the same Gmail inbox', async () => {
    const id = `${Date.now()}${(seq += 1)}`;
    const aliases = [
      `a.b.${id}@gmail.com`,
      `ab.${id}+1@gmail.com`,
      `a.b.${id}+2@googlemail.com`,
      `A.B.${id}@GMAIL.com`,
      `ab${'.'}${id}+x@gmail.com`,
    ];
    for (const alias of aliases) expect((await requestCode(alias)).status).toBe(200);
    expect((await requestCode(`ab.${id}+yet-another@gmail.com`)).status).toBe(429);
  });

  it('does not merge +tags at a domain whose rules are unknown', async () => {
    const id = `${Date.now()}${(seq += 1)}`;
    for (let i = 0; i < LIMIT; i += 1) {
      expect((await requestCode(`user${id}+a@example.test`)).status).toBe(200);
    }
    expect((await requestCode(`user${id}+a@example.test`)).status).toBe(429);
    // A different tag is a different mailbox as far as we can know.
    expect((await requestCode(`user${id}+b@example.test`)).status).toBe(200);
  });

  it('lets exactly the limit through when requests for one mailbox arrive at once', async () => {
    const email = unique();
    const results = await statuses(Array.from({ length: 14 }, () => email));
    expect(results.filter((status) => status === 200)).toHaveLength(LIMIT);
    expect(results.filter((status) => status === 429)).toHaveLength(14 - LIMIT);
    expect(sendSignInCode).toHaveBeenCalledTimes(LIMIT);
  });

  it('counts concurrent aliases of one inbox together', async () => {
    const id = `${Date.now()}${(seq += 1)}`;
    const aliases = Array.from({ length: 12 }, (_, i) =>
      i % 2 === 0 ? `x.y${id}+${i}@gmail.com` : `xy${id}@gmail.com`,
    );
    const results = await statuses(aliases);
    expect(results.filter((status) => status === 200)).toHaveLength(LIMIT);
  });

  it('keeps different mailboxes independent', async () => {
    const [first, second] = [unique(), unique()];
    for (let i = 0; i < LIMIT; i += 1) await requestCode(first);
    expect((await requestCode(first)).status).toBe(429);
    expect((await requestCode(second)).status).toBe(200);
    expect((await requestCode(unique('example.org'))).status).toBe(200);
  });

  it('starts a new window after an hour, and not a minute before', async () => {
    const email = unique();
    for (let i = 0; i < LIMIT; i += 1) await requestCode(email);
    expect((await requestCode(email)).status).toBe(429);

    const key = `email-otp:${email}`;
    const ageBy = (ms: number) =>
      handle.db
        .update(schema.rateLimits)
        .set({ lastRequest: Date.now() - ms })
        .where(eq(schema.rateLimits.key, key));

    await ageBy(HOUR - 60_000);
    expect((await requestCode(email)).status).toBe(429);

    await ageBy(HOUR + 1_000);
    expect((await requestCode(email)).status).toBe(200);
    const [row] = await handle.db
      .select({ count: schema.rateLimits.count })
      .from(schema.rateLimits)
      .where(eq(schema.rateLimits.key, key));
    expect(row?.count).toBe(1);
    // The fresh window is a real one: it fills up again.
    for (let i = 1; i < LIMIT; i += 1) expect((await requestCode(email)).status).toBe(200);
    expect((await requestCode(email)).status).toBe(429);
  });

  it('the shared limiter also bounds other keys (used for the takedown form, per visitor)', async () => {
    const key = `email-otp:limiter-${Date.now()}`;
    const now = Date.now();
    const hits = await Promise.all(
      Array.from({ length: 9 }, () => fixedWindow.hitFixedWindow(key, 3, HOUR, now)),
    );
    expect(hits.filter(Boolean)).toHaveLength(3);
    expect(await fixedWindow.hitFixedWindow(`${key}-other`, 3, HOUR, now)).toBe(true);
    // An hour later the same key is open again.
    expect(await fixedWindow.hitFixedWindow(key, 3, HOUR, now + HOUR + 1)).toBe(true);
  });
});
