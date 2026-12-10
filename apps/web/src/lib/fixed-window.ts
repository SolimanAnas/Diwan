import 'server-only';
import { randomUUID } from 'node:crypto';
import { schema } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { getDb } from './db';

/**
 * Count one hit against `key` in a fixed window (kept in Better Auth's rate_limits table, so no
 * schema change) and say whether it is within `max`. One atomic upsert: concurrent callers are
 * serialised on the row lock, so each gets a distinct count and the limit cannot be overshot.
 * A window that started more than `windowMs` ago is reset by the same statement.
 * `now` is only for tests.
 */
export async function hitFixedWindow(
  key: string,
  max: number,
  windowMs: number,
  now = Date.now(),
): Promise<boolean> {
  const { rateLimits } = schema;
  const windowStart = now - windowMs;
  const expired = sql`${rateLimits.lastRequest} < ${windowStart}::bigint`;
  const [row] = await getDb()
    .insert(rateLimits)
    .values({ id: randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${expired} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${expired} THEN ${now}::bigint ELSE ${rateLimits.lastRequest} END`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 0) <= max;
}
