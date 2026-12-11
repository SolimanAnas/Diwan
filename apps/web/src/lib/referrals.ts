import 'server-only';
import { randomBytes } from 'node:crypto';
import { schema } from '@workspace/db';
import { and, count, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { getDb } from './db';
import { notifyInTransaction } from './notifications';

const { profiles, referrals } = schema;

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** The cookie that carries an invite link's code until the visitor makes a profile. */
export const REFERRAL_COOKIE = 'diwan_ref';
export const REFERRAL_COOKIE_DAYS = 30;
export const REFERRAL_CODE_RE = /^[\w-]{6,16}$/u;

/** Friends who must join and read for the «سفير ديوان» frame. */
export const AMBASSADOR_TARGET = 3;

/** The reader's invite code: made the first time they ask for it, then kept. */
export async function ensureReferralCode(userId: string): Promise<string> {
  const db = getDb();
  const [row] = await db
    .select({ code: profiles.referralCode })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  if (row?.code) return row.code;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomBytes(6).toString('base64url');
    const [saved] = await db
      .update(profiles)
      .set({ referralCode: code })
      .where(and(eq(profiles.userId, userId), sql`${profiles.referralCode} IS NULL`))
      .returning({ code: profiles.referralCode })
      .catch(() => []); // a (very unlikely) clash with another reader's code: try another
    if (saved?.code) return saved.code;
    const [again] = await db
      .select({ code: profiles.referralCode })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
    if (again?.code) return again.code;
  }
  throw new Error('could not make a referral code');
}

/**
 * A new reader arrived through an invite link: remember who invited them. Ignored for
 * unknown codes, for inviting yourself, and when the reader was already recorded.
 */
export async function recordReferral(referredId: string, code: string): Promise<boolean> {
  if (!REFERRAL_CODE_RE.test(code)) return false;
  const db = getDb();
  const [inviter] = await db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(eq(profiles.referralCode, code))
    .limit(1);
  if (!inviter || inviter.userId === referredId) return false;
  const added = await db
    .insert(referrals)
    .values({ referredId, referrerId: inviter.userId })
    .onConflictDoNothing()
    .returning({ id: referrals.referredId });
  return added.length > 0;
}

/**
 * Count the friend's invitation once they are really here: at least a day old, and they
 * have posted, saved three verses or finished a duel. Tells the inviter. Returns the
 * inviter's id when this call is the one that counted it.
 */
export async function qualifyReferral(db: Db | Tx, referredId: string): Promise<string | null> {
  const rows = await db.execute<{ referrer_id: string }>(sql`
    UPDATE referrals r SET qualified_at = now()
    FROM users u
    WHERE r.referred_id = ${referredId} AND r.qualified_at IS NULL
      AND u.id = r.referred_id AND u.created_at <= now() - interval '1 day'
      AND (
        EXISTS (SELECT 1 FROM posts p WHERE p.author_id = ${referredId} AND p.deleted_at IS NULL)
        OR (SELECT count(*) FROM saved_items s WHERE s.user_id = ${referredId}) >= 3
        OR EXISTS (
          SELECT 1 FROM duel_participants dp JOIN duels d ON d.id = dp.duel_id
          WHERE dp.user_id = ${referredId} AND d.status = 'finished'
        )
      )
    RETURNING r.referrer_id
  `);
  const referrerId = rows[0]?.referrer_id;
  if (!referrerId) return null;
  await notifyInTransaction(db as Tx, [
    { recipientId: referrerId, actorId: referredId, kind: 'referral' },
  ]);
  return referrerId;
}

export interface ReferralStats {
  joined: number;
  counted: number;
}

export async function referralStats(userId: string): Promise<ReferralStats> {
  const [row] = await getDb()
    .select({
      joined: count(),
      counted: count(referrals.qualifiedAt),
    })
    .from(referrals)
    .where(eq(referrals.referrerId, userId));
  return { joined: row?.joined ?? 0, counted: row?.counted ?? 0 };
}

/** Friends who joined and are active (the count behind the ambassador frame). */
export async function countedReferrals(db: Db | Tx, userId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(referrals)
    .where(and(eq(referrals.referrerId, userId), isNotNull(referrals.qualifiedAt)));
  return row?.value ?? 0;
}

/** Count every waiting friend of this reader who has become active since (on opening /invite). */
export async function qualifyPending(referrerId: string): Promise<number> {
  const db = getDb();
  const waiting = await db
    .select({ id: referrals.referredId })
    .from(referrals)
    .where(and(eq(referrals.referrerId, referrerId), isNull(referrals.qualifiedAt)))
    .limit(50);
  let counted = 0;
  for (const row of waiting) {
    if (await qualifyReferral(db, row.id)) counted++;
  }
  return counted;
}
