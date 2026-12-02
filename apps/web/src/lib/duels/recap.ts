import 'server-only';
import { schema } from '@workspace/db';
import type { DuelResult, DuelRules, DuelState, Seat } from '@workspace/duel-engine';
import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { columns, recapIsPublic, sharesPublicly } from '../audio-access';
import { getDb } from '../db';
import { activePublicSharingConsent } from '../voice';
import { botProfile, type TurnView } from './shared';
import { verseViewer } from './view';

const { duelParticipants, duels, profiles } = schema;

export interface RecapPlayer {
  seat: Seat;
  kind: 'human' | 'library_bot';
  name: string;
  handle: string | null;
  score: number;
  strikes: number;
  result: 'won' | 'lost' | 'draw' | 'abandoned' | null;
  botLevel: string | null;
}

export interface RecapView {
  id: string;
  isPublic: boolean;
  /** The viewer played in this duel (they may see it before it is public). */
  viewerIsPlayer: boolean;
  rules: DuelRules;
  players: [RecapPlayer, RecapPlayer];
  result: DuelResult | null;
  endedAt: string | null;
  /** In order, first turn first. */
  turns: TurnView[];
}

export type RecapError = 'not_found' | 'not_finished' | 'sharing_required';

export class RecapFailure extends Error {
  constructor(readonly code: RecapError) {
    super(code);
  }
}

export const RECAP_ERROR_MESSAGES: Record<RecapError, string> = {
  not_found: 'لم نجد هذا السجال.',
  not_finished: 'تُنشر الملخصات بعد انتهاء السجال.',
  sharing_required:
    'لتضمين تسجيلاتك وافق أولًا على مشاركة تسجيلاتك المنشورة (من الإعدادات أو عند نشر إلقاء).',
};

/**
 * A player agrees (or no longer agrees) to publish the duel's recap, and
 * chooses whether their own recordings may be heard in it. The recap is
 * public only while every human player agrees; withdrawing makes it private
 * again at once.
 */
export async function setRecapSharing(
  userId: string,
  duelId: string,
  choice: { publish: boolean; includeAudio: boolean },
): Promise<void> {
  const db = getDb();
  const [row] = await db
    .select({ participantId: duelParticipants.id, status: duels.status })
    .from(duelParticipants)
    .innerJoin(duels, eq(duels.id, duelParticipants.duelId))
    .where(and(eq(duelParticipants.duelId, duelId), eq(duelParticipants.userId, userId)))
    .limit(1);
  if (!row) throw new RecapFailure('not_found');
  if (row.status !== 'finished') throw new RecapFailure('not_finished');
  const includeAudio = choice.publish && choice.includeAudio;
  if (includeAudio && !(await activePublicSharingConsent(userId))) {
    throw new RecapFailure('sharing_required');
  }
  await db
    .update(duelParticipants)
    .set({
      recapConsentAt: choice.publish
        ? sql`coalesce(${duelParticipants.recapConsentAt}, now())`
        : null,
      recapIncludeAudio: includeAudio,
    })
    .where(eq(duelParticipants.id, row.participantId));
}

/**
 * The recap of a finished duel: public when every human player agreed, and
 * always visible to its players (as a preview). Labels are the duel's own:
 * how each verse was identified, how its text was entered, how it was judged.
 * A player's recordings play here only if they chose to include them and
 * still allow public sharing (players of the duel can always hear them).
 */
export async function getRecap(duelId: string, viewerId: string | null): Promise<RecapView | null> {
  const db = getDb();
  const [duel] = await db
    .select({
      id: duels.id,
      status: duels.status,
      state: duels.state,
      endedAt: duels.endedAt,
      isPublic: recapIsPublic(columns.duelId),
    })
    .from(duels)
    .where(eq(duels.id, duelId))
    .limit(1);
  if (!duel || duel.status !== 'finished' || !duel.state) return null;

  const participants = await db
    .select({
      seat: duelParticipants.seat,
      kind: duelParticipants.kind,
      userId: duelParticipants.userId,
      score: duelParticipants.score,
      strikes: duelParticipants.strikes,
      result: duelParticipants.result,
      includeAudio: duelParticipants.recapIncludeAudio,
      shares: sharesPublicly(sql.raw('"duel_participants"."user_id"')),
      name: profiles.displayName,
      handle: profiles.handle,
      botLevel: duelParticipants.botLevel,
    })
    .from(duelParticipants)
    .leftJoin(profiles, eq(profiles.userId, duelParticipants.userId))
    .where(eq(duelParticipants.duelId, duelId));
  const viewerIsPlayer = viewerId !== null && participants.some((row) => row.userId === viewerId);
  if (!duel.isPublic && !viewerIsPlayer) return null;

  const state = duel.state as DuelState;
  const toVerseView = await verseViewer(state.history.map((record) => record.verse));
  const audible = new Map(
    participants.map((row) => [
      row.seat,
      viewerIsPlayer || (row.includeAudio && Boolean(row.shares)),
    ]),
  );

  const players = ([0, 1] as const).map((seat): RecapPlayer => {
    const row = participants.find((participant) => participant.seat === seat);
    return {
      seat,
      kind: row?.kind ?? 'human',
      name: row?.kind === 'library_bot' ? botProfile(row.botLevel).name : (row?.name ?? 'قارئ'),
      handle: row?.kind === 'library_bot' ? null : (row?.handle ?? null),
      score: row?.score ?? 0,
      strikes: row?.strikes ?? 0,
      result: row?.result ?? null,
      botLevel: row?.kind === 'library_bot' ? (row.botLevel ?? 'medium') : null,
    };
  }) as [RecapPlayer, RecapPlayer];

  return {
    id: duel.id,
    isPublic: Boolean(duel.isPublic),
    viewerIsPlayer,
    rules: state.rules,
    players,
    result: state.result,
    endedAt: duel.endedAt?.toISOString() ?? null,
    turns: state.history.map((record) => {
      const verse = record.verse ? toVerseView(record.verse) : null;
      return {
        number: record.number,
        seat: record.seat,
        requiredLetter: record.requiredLetter,
        verdict: record.verdict,
        reason: record.reason,
        points: record.points,
        review: record.review ?? null,
        // Recordings a player did not share are left out entirely.
        verse:
          verse && !audible.get(record.seat)
            ? { ...verse, audioUrl: null, audioDeleted: false }
            : verse,
      };
    }),
  };
}

export interface PublicRecapItem {
  id: string;
  opponentName: string;
  myScore: number;
  theirScore: number;
  result: RecapPlayer['result'];
  endedAt: Date | null;
}

/** A player's public recaps, newest first (for their profile). */
export async function listPublicRecaps(userId: string, limit = 20): Promise<PublicRecapItem[]> {
  const db = getDb();
  const mine = await db
    .select({
      id: duels.id,
      seat: duelParticipants.seat,
      score: duelParticipants.score,
      result: duelParticipants.result,
      endedAt: duels.endedAt,
    })
    .from(duelParticipants)
    .innerJoin(duels, eq(duels.id, duelParticipants.duelId))
    .where(
      and(
        eq(duelParticipants.userId, userId),
        isNotNull(duelParticipants.recapConsentAt),
        recapIsPublic(columns.duelId),
      ),
    )
    .orderBy(desc(duels.endedAt))
    .limit(limit);
  if (mine.length === 0) return [];
  const others = await db
    .select({
      duelId: duelParticipants.duelId,
      seat: duelParticipants.seat,
      kind: duelParticipants.kind,
      score: duelParticipants.score,
      name: profiles.displayName,
      botLevel: duelParticipants.botLevel,
    })
    .from(duelParticipants)
    .leftJoin(profiles, eq(profiles.userId, duelParticipants.userId))
    .where(
      inArray(
        duelParticipants.duelId,
        mine.map((row) => row.id),
      ),
    );
  return mine.map((row) => {
    const opponent = others.find((other) => other.duelId === row.id && other.seat !== row.seat);
    return {
      id: row.id,
      opponentName:
        opponent?.kind === 'library_bot'
          ? botProfile(opponent.botLevel).name
          : (opponent?.name ?? 'قارئ'),
      myScore: row.score,
      theirScore: opponent?.score ?? 0,
      result: row.result,
      endedAt: row.endedAt,
    };
  });
}
