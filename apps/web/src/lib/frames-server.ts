import 'server-only';
import { schema } from '@workspace/db';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { getDb } from './db';
import { serverEnv } from './env';
import { FRAMES, isFrameKey, isVipActive, longestDailyRun, type FrameKey } from './frames';
import { notifyInTransaction } from './notifications';
import { countedReferrals, qualifyReferral } from './referrals';

const { userFrames, profiles, users } = schema;

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Days and nights are counted in Arabia Standard Time, where most readers are. */
const ZONE = 'Asia/Riyadh';

/** The reader's progress toward each frame that is earned by activity. */
export async function frameProgress(
  db: Db | Tx,
  userId: string,
): Promise<Partial<Record<FrameKey, number>>> {
  const [counts] = await db.execute<{
    saved: number;
    nights: number;
    spark: number;
    wins: number;
    recitations: number;
    majlis_days: number;
    hosted: number;
  }>(sql`
    WITH activity AS (
      SELECT created_at AS at FROM posts WHERE author_id = ${userId} AND deleted_at IS NULL
      UNION ALL
      SELECT joined_at FROM duel_participants WHERE user_id = ${userId}
    )
    SELECT
      (SELECT count(*)::int FROM saved_items WHERE user_id = ${userId}) AS saved,
      (SELECT count(DISTINCT ((at AT TIME ZONE ${ZONE}) - interval '6 hours')::date)::int
         FROM activity
         WHERE extract(hour FROM at AT TIME ZONE ${ZONE}) >= 22
            OR extract(hour FROM at AT TIME ZONE ${ZONE}) < 4) AS nights,
      (SELECT count(*)::int FROM post_reactions r JOIN posts p ON p.id = r.post_id
         WHERE p.author_id = ${userId} AND r.user_id <> ${userId}
           AND p.kind IN ('original', 'thought') AND p.deleted_at IS NULL) AS spark,
      (SELECT coalesce(max(wins), 0)::int FROM player_duel_stats WHERE user_id = ${userId}) AS wins,
      (SELECT count(*)::int FROM posts
         WHERE author_id = ${userId} AND kind = 'recitation' AND deleted_at IS NULL
           AND moderation_state = 'visible') AS recitations,
      (SELECT count(*)::int FROM duels d
         WHERE d.created_by = ${userId}
           AND EXISTS (SELECT 1 FROM duel_participants p
                       WHERE p.duel_id = d.id AND p.user_id IS NOT NULL AND p.user_id <> ${userId})) AS hosted,
      (SELECT count(DISTINCT (created_at AT TIME ZONE ${ZONE})::date)::int FROM posts
         WHERE author_id = ${userId} AND deleted_at IS NULL) AS majlis_days
  `);
  const friends = await countedReferrals(db, userId);
  const days = await db.execute<{ day: string }>(sql`
    SELECT DISTINCT to_char(at AT TIME ZONE ${ZONE}, 'YYYY-MM-DD') AS day FROM (
      SELECT created_at AS at FROM posts WHERE author_id = ${userId} AND deleted_at IS NULL
      UNION ALL
      SELECT joined_at FROM duel_participants WHERE user_id = ${userId}
    ) a
    WHERE at > now() - interval '400 days'
    ORDER BY day
  `);

  return {
    'poetry-lover': counts?.saved ?? 0,
    'night-reader': counts?.nights ?? 0,
    'creative-spark': counts?.spark ?? 0,
    'challenge-champion': counts?.wins ?? 0,
    'high-achiever': longestDailyRun(days.map((row) => row.day)),
    'verse-contributor': counts?.recitations ?? 0,
    host: counts?.hosted ?? 0,
    'majlis-member': counts?.majlis_days ?? 0,
    ambassador: friends,
  };
}

/**
 * Record any frame the reader has newly earned, and tell them. Earned frames are kept even
 * if the activity behind them later shrinks (a deleted post, an unsaved verse).
 */
export async function syncFrames(db: Db | Tx, userId: string): Promise<FrameKey[]> {
  // A friend who came by this reader's invite counts once they are active: tell the
  // inviter, and let their ambassador frame follow.
  const inviter = await qualifyReferral(db, userId);
  if (inviter) await syncFrames(db, inviter);
  const progress = await frameProgress(db, userId);
  const due = FRAMES.filter(
    (frame) =>
      frame.award === 'earned' &&
      frame.target !== undefined &&
      (progress[frame.key] ?? 0) >= frame.target,
  ).map((frame) => frame.key);
  const { founder, vip } = await reservedFrames(db, userId);
  if (founder) due.push('founder');
  if (vip) due.push('vip');
  else await revokeVipFrame(db, userId);
  if (due.length === 0) return [];

  const added = await db
    .insert(userFrames)
    .values(due.map((frameKey) => ({ userId, frameKey })))
    .onConflictDoNothing()
    .returning({ key: userFrames.frameKey });
  const keys = added.map((row) => row.key).filter(isFrameKey);
  // The founder's frame is put on the first time, unless another is already worn.
  if (keys.includes('founder')) {
    await db
      .update(profiles)
      .set({ frameKey: 'founder' })
      .where(and(eq(profiles.userId, userId), isNull(profiles.frameKey)));
  }
  await notifyInTransaction(
    db as Tx,
    keys.map((frameKey) => ({
      recipientId: userId,
      actorId: null,
      kind: 'frame' as const,
      data: { frameKey },
    })),
  );
  return keys;
}

/**
 * Whether the account signs in with a configured founder or VIP email. Those two frames are
 * reserved: nobody else can have them, and they cannot be granted by hand.
 */
async function reservedFrames(
  db: Db | Tx,
  userId: string,
): Promise<{ founder: boolean; vip: boolean }> {
  const { FOUNDER_EMAILS: founders, VIP_EMAILS: vips } = serverEnv();
  const [row] = await db
    .select({ email: users.email, vipUntil: profiles.vipUntil })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);
  const email = row?.email.trim().toLowerCase();
  return {
    founder: Boolean(email && founders.includes(email)),
    vip: isVipActive(row?.vipUntil, Boolean(email && vips.includes(email))),
  };
}

/** Take the VIP frame back (and off the reader's picture) once their membership has lapsed. */
async function revokeVipFrame(db: Db | Tx, userId: string): Promise<boolean> {
  const removed = await db
    .delete(userFrames)
    .where(and(eq(userFrames.userId, userId), eq(userFrames.frameKey, 'vip')))
    .returning({ key: userFrames.frameKey });
  if (removed.length === 0) return false;
  await db
    .update(profiles)
    .set({ frameKey: null })
    .where(and(eq(profiles.userId, userId), eq(profiles.frameKey, 'vip')));
  return true;
}

/**
 * Take the VIP frame from every reader whose membership has lapsed, for those who do not come
 * back to trigger `syncFrames` themselves (their frame would otherwise stay on their posts).
 * Meant for the scheduled sweep. Returns how many frames were taken back.
 */
export async function lapseExpiredVip(db: Db | Tx, now: Date = new Date()): Promise<number> {
  const listed = new Set(serverEnv().VIP_EMAILS);
  const holders = await db
    .select({ userId: userFrames.userId, email: users.email, vipUntil: profiles.vipUntil })
    .from(userFrames)
    .innerJoin(users, eq(users.id, userFrames.userId))
    .leftJoin(profiles, eq(profiles.userId, userFrames.userId))
    .where(eq(userFrames.frameKey, 'vip'));
  let lapsed = 0;
  for (const holder of holders) {
    const active = isVipActive(holder.vipUntil, listed.has(holder.email.trim().toLowerCase()), now);
    if (!active && (await revokeVipFrame(db, holder.userId))) lapsed += 1;
  }
  return lapsed;
}

/** Best effort, after an action: a failure never fails the action. */
export async function syncFramesQuietly(userId: string): Promise<void> {
  try {
    await syncFrames(getDb(), userId);
  } catch (error) {
    console.error('syncFrames failed', error);
  }
}

/** Grant a frame by hand (team frames). Returns false if the reader already had it. */
export async function grantFrame(
  db: Db | Tx,
  userId: string,
  frameKey: FrameKey,
  grantedBy: string | null,
): Promise<boolean> {
  const added = await db
    .insert(userFrames)
    .values({ userId, frameKey, grantedBy })
    .onConflictDoNothing()
    .returning({ key: userFrames.frameKey });
  if (added.length === 0) return false;
  await notifyInTransaction(db as Tx, [
    { recipientId: userId, actorId: grantedBy, kind: 'frame', data: { frameKey } },
  ]);
  return true;
}

export interface EarnedFrame {
  key: FrameKey;
  earnedAt: Date;
}

export async function getEarnedFrames(userId: string): Promise<EarnedFrame[]> {
  const rows = await getDb()
    .select({ key: userFrames.frameKey, earnedAt: userFrames.earnedAt })
    .from(userFrames)
    .where(eq(userFrames.userId, userId))
    .orderBy(asc(userFrames.earnedAt));
  return rows.filter((row): row is EarnedFrame => isFrameKey(row.key));
}

/** Wear an earned frame, or none. Returns false if the reader has not earned it. */
export async function setWornFrame(userId: string, frameKey: FrameKey | null): Promise<boolean> {
  const db = getDb();
  if (frameKey) {
    const [owned] = await db
      .select({ key: userFrames.frameKey })
      .from(userFrames)
      .where(and(eq(userFrames.userId, userId), eq(userFrames.frameKey, frameKey)))
      .limit(1);
    if (!owned) return false;
  }
  await db.update(profiles).set({ frameKey }).where(eq(profiles.userId, userId));
  return true;
}
