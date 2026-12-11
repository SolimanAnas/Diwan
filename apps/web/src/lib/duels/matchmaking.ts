import { randomBytes } from 'node:crypto';
import { schema } from '@workspace/db';
import {
  DEFAULT_RULES,
  ENGINE_VERSION,
  INITIAL_RATING,
  startDuel,
  type DuelMode,
} from '@workspace/duel-engine';
import { and, asc, eq, gt, lte, ne, or, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { ensureActiveSeasonId } from './settlement';
import { DUEL_LETTERS } from './shared';

const { blocks, duelEvents, duelParticipants, duelQueue, duels, playerDuelStats } = schema;

export const QUEUE_INITIAL_RANGE = 150;
export const QUEUE_MAX_RANGE = 400;
export const QUEUE_EXPANSION_SECONDS = 30;
export const QUEUE_TIMEOUT_SECONDS = 90;
export const QUEUE_STALE_SECONDS = 25;

/**
 * Expanding rating window: starts at ±150 and linearly widens to ±400 over 30s.
 */
export function allowedRatingRange(waitSeconds: number): number {
  const clamped = Math.max(0, Math.min(waitSeconds, QUEUE_EXPANSION_SECONDS));
  return Math.round(
    QUEUE_INITIAL_RANGE +
      ((QUEUE_MAX_RANGE - QUEUE_INITIAL_RANGE) * clamped) / QUEUE_EXPANSION_SECONDS,
  );
}

export type QueueStatusResult =
  | { status: 'idle' }
  | {
      status: 'waiting';
      mode: DuelMode;
      rating: number;
      waitSeconds: number;
      currentRange: number;
      expiresAt: string;
    }
  | {
      status: 'matched';
      duelId: string;
      mode: DuelMode;
      rating: number;
    }
  | { status: 'cancelled' | 'expired' };

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

function pickRankedLetter(): string {
  const common = DUEL_LETTERS.filter((l) => !['ث', 'ذ', 'ظ', 'غ', 'خ'].includes(l));
  const pool = common.length > 0 ? common : DUEL_LETTERS;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

/** Expire timed-out or disconnected (`lastHeartbeatAt` stale) queue entries. */
export async function cleanupStaleQueueEntries(tx: Tx, now: Date = new Date()): Promise<number> {
  const staleCutoff = new Date(now.getTime() - QUEUE_STALE_SECONDS * 1000);
  const expired = await tx
    .update(duelQueue)
    .set({ status: 'expired' })
    .where(
      and(
        eq(duelQueue.status, 'waiting'),
        or(lte(duelQueue.expiresAt, now), lte(duelQueue.lastHeartbeatAt, staleCutoff)),
      ),
    )
    .returning({ id: duelQueue.id });
  return expired.length;
}

async function createMatchedRankedDuel(
  tx: Tx,
  options: {
    user0: string;
    user1: string;
    mode: DuelMode;
    now: Date;
  },
): Promise<string> {
  const { user0, user1, mode, now } = options;
  if (user0 === user1) {
    throw new Error('Cannot match a player with themselves');
  }
  const seasonId = await ensureActiveSeasonId(tx, now);
  const rules = {
    ...DEFAULT_RULES,
    mode,
    letter: mode === 'same_letter' ? pickRankedLetter() : null,
  };

  const started = startDuel({ rules, players: ['human', 'human'], firstSeat: 0, at: now });

  const [duel] = await tx
    .insert(duels)
    .values({
      mode: rules.mode,
      rules,
      visibility: 'private',
      isRanked: true,
      seasonId,
      inviteCode: randomBytes(9).toString('base64url'),
      status: 'active',
      createdBy: user0,
      engineVersion: ENGINE_VERSION,
      state: started.state,
      lastEventSeq: started.events.length,
      deadlineAt: started.state.turn ? new Date(started.state.turn.deadline) : null,
      startedAt: now,
    })
    .returning();

  const participants = await tx
    .insert(duelParticipants)
    .values([
      { duelId: duel!.id, userId: user0, kind: 'human', seat: 0 },
      { duelId: duel!.id, userId: user1, kind: 'human', seat: 1 },
    ])
    .returning();

  if (started.events.length > 0) {
    await tx.insert(duelEvents).values(
      started.events.map((event, index) => ({
        duelId: duel!.id,
        seq: index + 1,
        type: event.type,
        payload: event,
        actorParticipantId: participants[0]!.id,
      })),
    );
  }

  return duel!.id;
}

async function tryMatchWaitingRow(
  tx: Tx,
  myRow: typeof duelQueue.$inferSelect,
  now: Date,
): Promise<QueueStatusResult> {
  const staleCutoff = new Date(now.getTime() - QUEUE_STALE_SECONDS * 1000);
  const myWaitSeconds = Math.max(0, Math.floor((now.getTime() - myRow.joinedAt.getTime()) / 1000));
  const myRange = allowedRatingRange(myWaitSeconds);

  const candidates = await tx
    .select()
    .from(duelQueue)
    .where(
      and(
        eq(duelQueue.status, 'waiting'),
        eq(duelQueue.mode, myRow.mode),
        ne(duelQueue.userId, myRow.userId),
        gt(duelQueue.expiresAt, now),
        gt(duelQueue.lastHeartbeatAt, staleCutoff),
        sql`NOT EXISTS (
          SELECT 1 FROM ${blocks} b
          WHERE (b.blocker_id = ${myRow.userId} AND b.blocked_id = ${duelQueue.userId})
             OR (b.blocker_id = ${duelQueue.userId} AND b.blocked_id = ${myRow.userId})
        )`,
        // Each side must accept the other's gender (profile setting «خصومك في السجال»).
        // A preference other than «any» needs the other reader to have said their gender.
        sql`EXISTS (
          SELECT 1 FROM profiles me, profiles op
          WHERE me.user_id = ${myRow.userId} AND op.user_id = ${duelQueue.userId}
            AND (me.duel_opponent_gender = 'any' OR me.duel_opponent_gender::text = op.gender::text)
            AND (op.duel_opponent_gender = 'any' OR op.duel_opponent_gender::text = me.gender::text)
        )`,
      ),
    )
    .orderBy(sql`ABS(${duelQueue.rating} - ${myRow.rating})`, asc(duelQueue.joinedAt))
    .for('update', { skipLocked: true })
    .limit(5);

  for (const opp of candidates) {
    const oppWaitSeconds = Math.max(0, Math.floor((now.getTime() - opp.joinedAt.getTime()) / 1000));
    const oppRange = allowedRatingRange(oppWaitSeconds);
    const effectiveRange = Math.max(myRange, oppRange);
    if (Math.abs(opp.rating - myRow.rating) > effectiveRange) {
      continue;
    }

    const duelId = await createMatchedRankedDuel(tx, {
      user0: opp.userId,
      user1: myRow.userId,
      mode: myRow.mode,
      now,
    });

    await tx
      .update(duelQueue)
      .set({ status: 'matched', duelId, matchedAt: now })
      .where(or(eq(duelQueue.id, myRow.id), eq(duelQueue.id, opp.id)));

    return {
      status: 'matched',
      duelId,
      mode: myRow.mode,
      rating: myRow.rating,
    };
  }

  return {
    status: 'waiting',
    mode: myRow.mode,
    rating: myRow.rating,
    waitSeconds: myWaitSeconds,
    currentRange: myRange,
    expiresAt: myRow.expiresAt.toISOString(),
  };
}

/**
 * Join the ranked matchmaking queue (or reconnect to an existing waiting/matched
 * entry) and immediately attempt an atomic match.
 */
export async function enqueueRankedMatch(
  userId: string,
  mode: DuelMode,
  now: Date = new Date(),
): Promise<QueueStatusResult> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await ensureActiveSeasonId(tx, now);
    await cleanupStaleQueueEntries(tx, now);

    const [stats] = await tx
      .select({ rating: playerDuelStats.rating })
      .from(playerDuelStats)
      .where(eq(playerDuelStats.userId, userId))
      .limit(1);
    const rating = stats?.rating ?? INITIAL_RATING;

    const [existing] = await tx
      .select()
      .from(duelQueue)
      .where(eq(duelQueue.userId, userId))
      .for('update')
      .limit(1);

    if (existing?.status === 'matched' && existing.duelId) {
      const [activeDuel] = await tx
        .select({ status: duels.status })
        .from(duels)
        .where(eq(duels.id, existing.duelId))
        .limit(1);
      if (activeDuel?.status === 'active') {
        return {
          status: 'matched',
          duelId: existing.duelId,
          mode: existing.mode,
          rating: existing.rating,
        };
      }
    }

    const expiresAt = new Date(now.getTime() + QUEUE_TIMEOUT_SECONDS * 1000);
    let myRow: typeof duelQueue.$inferSelect;

    if (
      existing &&
      existing.status === 'waiting' &&
      existing.mode === mode &&
      existing.expiresAt > now
    ) {
      const [updated] = await tx
        .update(duelQueue)
        .set({ lastHeartbeatAt: now, rating })
        .where(eq(duelQueue.id, existing.id))
        .returning();
      myRow = updated!;
    } else if (existing) {
      const [updated] = await tx
        .update(duelQueue)
        .set({
          mode,
          rating,
          status: 'waiting',
          duelId: null,
          joinedAt: now,
          lastHeartbeatAt: now,
          expiresAt,
          matchedAt: null,
        })
        .where(eq(duelQueue.id, existing.id))
        .returning();
      myRow = updated!;
    } else {
      const [inserted] = await tx
        .insert(duelQueue)
        .values({
          userId,
          mode,
          rating,
          status: 'waiting',
          joinedAt: now,
          lastHeartbeatAt: now,
          expiresAt,
        })
        .returning();
      myRow = inserted!;
    }

    return tryMatchWaitingRow(tx, myRow, now);
  });
}

/**
 * Poll / heartbeat the current player's ranked queue entry (supports reconnect).
 */
export async function pollRankedQueue(
  userId: string,
  now: Date = new Date(),
): Promise<QueueStatusResult> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await cleanupStaleQueueEntries(tx, now);

    const [myRow] = await tx
      .select()
      .from(duelQueue)
      .where(eq(duelQueue.userId, userId))
      .for('update')
      .limit(1);

    if (!myRow) return { status: 'idle' };
    if (myRow.status === 'matched' && myRow.duelId) {
      const [duelRow] = await tx
        .select({ status: duels.status })
        .from(duels)
        .where(eq(duels.id, myRow.duelId))
        .limit(1);
      if (duelRow?.status === 'active') {
        return {
          status: 'matched',
          duelId: myRow.duelId,
          mode: myRow.mode,
          rating: myRow.rating,
        };
      }
      return { status: 'idle' };
    }
    if (myRow.status === 'cancelled' || myRow.status === 'expired') {
      return { status: myRow.status };
    }
    if (myRow.expiresAt <= now) {
      await tx.update(duelQueue).set({ status: 'expired' }).where(eq(duelQueue.id, myRow.id));
      return { status: 'expired' };
    }

    const [updated] = await tx
      .update(duelQueue)
      .set({ lastHeartbeatAt: now })
      .where(eq(duelQueue.id, myRow.id))
      .returning();

    return tryMatchWaitingRow(tx, updated!, now);
  });
}

/** Cancel the current player's waiting queue entry. */
export async function cancelRankedQueue(userId: string): Promise<{ cancelled: boolean }> {
  const db = getDb();
  const updated = await db
    .update(duelQueue)
    .set({ status: 'cancelled' })
    .where(and(eq(duelQueue.userId, userId), eq(duelQueue.status, 'waiting')))
    .returning({ id: duelQueue.id });
  return { cancelled: updated.length > 0 };
}
