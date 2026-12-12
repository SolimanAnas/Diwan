import { randomUUID } from 'node:crypto';
import { createDatabase, schema, type DatabaseHandle } from '@workspace/db';
import { runMigrations } from '@workspace/db/migrate';
import { dropEverything, seedAll } from '@workspace/db/seed';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type * as Matchmaking from './matchmaking';
import type * as Views from './view';

const baseUrl = process.env.TEST_DATABASE_URL;

function queueDbUrl(url: string) {
  const parsed = new URL(url);
  const name = parsed.pathname.slice(1);
  parsed.pathname = `/${name}_queue`;
  return { url: parsed.toString(), name: `${name}_queue` };
}

describe.skipIf(!baseUrl)('ranked matchmaking queue (integration)', () => {
  let handle: DatabaseHandle;
  let matchmaking: typeof Matchmaking;
  let views: typeof Views;

  beforeAll(async () => {
    const target = queueDbUrl(baseUrl!);
    const admin = createDatabase(baseUrl!, { max: 1 });
    try {
      await admin.db.execute(sql.raw(`DROP DATABASE IF EXISTS "${target.name}" WITH (FORCE)`));
      await admin.db.execute(sql.raw(`CREATE DATABASE "${target.name}"`));
    } finally {
      await admin.close();
    }
    await runMigrations(target.url);
    handle = createDatabase(target.url, { max: 5 });
    await dropEverything(handle.db);
    await runMigrations(target.url);
    await seedAll(handle.db);

    process.env.DATABASE_URL = target.url;
    process.env.TEST_DATABASE_URL = target.url;
    process.env.APP_URL = 'http://localhost:3000';
    process.env.BETTER_AUTH_SECRET = 'test-secret-must-be-at-least-32-chars-long';

    matchmaking = await import('./matchmaking');
    views = await import('./view');
  });

  afterAll(async () => {
    if (handle) await handle.close();
  });

  async function makeUser(name: string, rating = 1000): Promise<string> {
    const id = randomUUID();
    await handle.db.insert(schema.users).values({
      id,
      name,
      email: `${id}@example.test`,
      emailVerified: true,
    });
    await handle.db.insert(schema.profiles).values({
      userId: id,
      displayName: name,
      handle: `h_${id.slice(0, 8)}`,
    });
    await handle.db.insert(schema.playerDuelStats).values({ userId: id, rating });
    return id;
  }

  it('expands rating range linearly from ±150 to ±400 over 30 seconds', () => {
    expect(matchmaking.allowedRatingRange(0)).toBe(150);
    expect(matchmaking.allowedRatingRange(15)).toBe(275);
    expect(matchmaking.allowedRatingRange(30)).toBe(400);
    expect(matchmaking.allowedRatingRange(60)).toBe(400);
  });

  it('matches two players in last_letter and never matches a player with themselves', async () => {
    const p1 = await makeUser('متسابق١', 1050);
    const p2 = await makeUser('متسابق٢', 1120);

    const first = await matchmaking.enqueueRankedMatch(p1, 'last_letter');
    expect(first.status).toBe('waiting');

    // Re-enqueueing same player updates heartbeat and never self-matches.
    const selfRetry = await matchmaking.enqueueRankedMatch(p1, 'last_letter');
    expect(selfRetry.status).toBe('waiting');

    const second = await matchmaking.enqueueRankedMatch(p2, 'last_letter');
    expect(second.status).toBe('matched');
    if (second.status !== 'matched') throw new Error('Expected matched');

    // Reconnect poll for p1 returns the same matched duel.
    const p1Poll = await matchmaking.pollRankedQueue(p1);
    expect(p1Poll).toMatchObject({ status: 'matched', duelId: second.duelId });

    const view = await views.getDuelView(second.duelId, p1);
    expect(view!.isRanked).toBe(true);
    expect(view!.status).toBe('active');
    expect(view!.players[0].kind).toBe('human');
    expect(view!.players[1]?.kind).toBe('human');
  });

  it('supports same_letter matching and respects rating-range expansion', async () => {
    const low = await makeUser('متسابق_منخفض', 1000);
    const far = await makeUser('متسابق_بعيد', 1300); // Δ = 300 (> 150 initial, <= 400 expanded)

    const t0 = new Date();
    expect((await matchmaking.enqueueRankedMatch(low, 'same_letter', t0)).status).toBe('waiting');

    // At t0 (0s wait, ±150), far player does not match yet.
    expect((await matchmaking.enqueueRankedMatch(far, 'same_letter', t0)).status).toBe('waiting');

    // Keep heartbeats alive at t15 (range ±275, still < 300).
    const t15 = new Date(t0.getTime() + 15_000);
    expect((await matchmaking.pollRankedQueue(low, t15)).status).toBe('waiting');
    expect((await matchmaking.pollRankedQueue(far, t15)).status).toBe('waiting');

    // After 30s (range expanded to ±400), polling matches them into a ranked same_letter duel.
    const t30 = new Date(t0.getTime() + 30_000);
    const matched = await matchmaking.pollRankedQueue(far, t30);
    expect(matched.status).toBe('matched');
  });

  it('prevents duplicate/concurrent matches under parallel requests', async () => {
    const u1 = await makeUser('متزامن١', 1000);
    const u2 = await makeUser('متزامن٢', 1010);
    const u3 = await makeUser('متزامن٣', 1020);

    try {
      const joins = await Promise.all([
        matchmaking.enqueueRankedMatch(u1, 'last_letter'),
        matchmaking.enqueueRankedMatch(u2, 'last_letter'),
        matchmaking.enqueueRankedMatch(u3, 'last_letter'),
      ]);

      // A join can return waiting while another write is still in flight.
      // Let the app's normal polling step settle the queue after all writes.
      await matchmaking.pollRankedQueue(u1);
      const polls = await Promise.all([
        matchmaking.pollRankedQueue(u1),
        matchmaking.pollRankedQueue(u2),
        matchmaking.pollRankedQueue(u3),
      ]);
      const matched = polls.filter((result) => result.status === 'matched');
      expect(matched).toHaveLength(2);
      expect(polls.filter((result) => result.status === 'waiting')).toHaveLength(1);
      const duelIds = new Set(
        [...joins, ...matched]
          .filter((result) => result.status === 'matched')
          .map((result) => result.duelId),
      );
      expect(duelIds.size).toBe(1);
    } finally {
      // Even if an assertion fails, don't leave a waiting player for the next case.
      await Promise.all([
        matchmaking.cancelRankedQueue(u1),
        matchmaking.cancelRankedQueue(u2),
        matchmaking.cancelRankedQueue(u3),
      ]);
    }
  });

  it('handles cancellation, timeout, and stale disconnect cleanup', async () => {
    const c = await makeUser('منسحب', 1000);
    const t0 = new Date();
    const enq = await matchmaking.enqueueRankedMatch(c, 'last_letter', t0);
    expect(enq.status).toBe('waiting');
    expect(await matchmaking.cancelRankedQueue(c)).toEqual({ cancelled: true });
    expect((await matchmaking.pollRankedQueue(c, t0)).status).toBe('cancelled');

    // Stale heartbeat cleanup (> 25s without polling)
    const stale = await makeUser('منقطع', 1000);
    await matchmaking.enqueueRankedMatch(stale, 'last_letter', t0);
    const tStale = new Date(t0.getTime() + 26_000);
    expect((await matchmaking.pollRankedQueue(stale, tStale)).status).toBe('expired');

    // Full timeout cleanup (> 90s)
    const timedOut = await makeUser('منتهي', 1000);
    await matchmaking.enqueueRankedMatch(timedOut, 'last_letter', t0);
    const [row] = await handle.db
      .select()
      .from(schema.duelQueue)
      .where(eq(schema.duelQueue.userId, timedOut));
    expect(row!.expiresAt.getTime()).toBeGreaterThan(t0.getTime());
    const tEnd = new Date(t0.getTime() + 95_000);
    expect((await matchmaking.pollRankedQueue(timedOut, tEnd)).status).toBe('expired');
  });

  it("pairs only readers who accept each other's gender", async () => {
    // Ratings far from the other tests' players, so only these three can meet.
    const setGender = (
      userId: string,
      gender: 'male' | 'female' | null,
      duelOpponentGender: 'any' | 'male' | 'female',
    ) =>
      handle.db
        .update(schema.profiles)
        .set({ gender, duelOpponentGender })
        .where(eq(schema.profiles.userId, userId));
    const woman = await makeUser('قارئة', 2600);
    const man = await makeUser('قارئ', 2610);
    const other = await makeUser('قارئة ثانية', 2620);
    await setGender(woman, 'female', 'female');
    await setGender(man, 'male', 'any');
    await setGender(other, 'female', 'any');

    expect((await matchmaking.enqueueRankedMatch(woman, 'last_letter')).status).toBe('waiting');
    // She accepts women only: the man waits instead of being paired with her.
    expect((await matchmaking.enqueueRankedMatch(man, 'last_letter')).status).toBe('waiting');
    await matchmaking.cancelRankedQueue(man);

    const paired = await matchmaking.enqueueRankedMatch(other, 'last_letter');
    expect(paired.status).toBe('matched');
    expect(await matchmaking.pollRankedQueue(woman)).toMatchObject({ status: 'matched' });
  });
});
