import { schema } from '@workspace/db';
import {
  INITIAL_RATING,
  computeDuelProgression,
  type DuelState,
  type Seat,
} from '@workspace/duel-engine';
import { and, count, eq, gte, isNotNull, ne, sql } from 'drizzle-orm';
import type { getDb } from '../db';
import { grantFrame, syncFrames } from '../frames-server';
import { notifyInTransaction, type NewNotification } from '../notifications';
import { unlockedAchievementKeys } from './achievements';

const {
  duelParticipants,
  duelSeasons,
  duelTurns,
  duels,
  playerAchievements,
  playerDuelStats,
  seasonStandings,
} = schema;

type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];
type DuelRow = typeof duels.$inferSelect;
type ParticipantRow = typeof duelParticipants.$inferSelect;

const DEFAULT_SEASON_SLUG = 'season-1-muallaqat';
const DEFAULT_SEASON_NAME_AR = 'موسم المعلّقات';
const SEASON_DURATION_MS = 56 * 86_400_000; // 8 weeks

/** Ensure an active ranked season exists and return its ID. */
export async function ensureActiveSeasonId(tx: Tx, now: Date = new Date()): Promise<string> {
  const [active] = await tx
    .select({ id: duelSeasons.id })
    .from(duelSeasons)
    .where(eq(duelSeasons.status, 'active'))
    .limit(1);
  if (active) return active.id;

  const [seasonCount] = await tx.select({ value: count() }).from(duelSeasons);
  if ((seasonCount?.value ?? 0) > 0) {
    throw new Error('No active ranked season is configured');
  }

  const [created] = await tx
    .insert(duelSeasons)
    .values({
      slug: DEFAULT_SEASON_SLUG,
      nameAr: DEFAULT_SEASON_NAME_AR,
      status: 'active',
      startsAt: now,
      endsAt: new Date(now.getTime() + SEASON_DURATION_MS),
    })
    .onConflictDoNothing({ target: duelSeasons.slug })
    .returning({ id: duelSeasons.id });
  if (created) return created.id;

  const [retryActive] = await tx
    .select({ id: duelSeasons.id })
    .from(duelSeasons)
    .where(eq(duelSeasons.status, 'active'))
    .limit(1);
  if (!retryActive) {
    throw new Error('No active ranked season is configured');
  }
  return retryActive.id;
}

async function ensureLifetimeStats(tx: Tx, userId: string) {
  await tx.insert(playerDuelStats).values({ userId }).onConflictDoNothing();
  const [row] = await tx
    .select()
    .from(playerDuelStats)
    .where(eq(playerDuelStats.userId, userId))
    .for('update')
    .limit(1);
  return row!;
}

async function ensureSeasonStanding(tx: Tx, seasonId: string, userId: string) {
  await tx.insert(seasonStandings).values({ seasonId, userId }).onConflictDoNothing();
  const [row] = await tx
    .select()
    .from(seasonStandings)
    .where(and(eq(seasonStandings.seasonId, seasonId), eq(seasonStandings.userId, userId)))
    .for('update')
    .limit(1);
  return row!;
}

async function countRecentRankedMatches(
  tx: Tx,
  duelId: string,
  userA: string,
  userB: string,
  ladder: DuelRow['ladder'],
  now: Date,
): Promise<number> {
  const since = new Date(now.getTime() - 24 * 3_600_000);
  const [row] = await tx
    .select({ value: count() })
    .from(duels)
    .where(
      and(
        ne(duels.id, duelId),
        eq(duels.isRanked, true),
        eq(duels.ladder, ladder),
        isNotNull(duels.settledAt),
        gte(duels.settledAt, since),
        sql`EXISTS (SELECT 1 FROM ${duelTurns} dt WHERE dt.duel_id = ${duels.id})`,
        sql`EXISTS (SELECT 1 FROM ${duelParticipants} dp WHERE dp.duel_id = ${duels.id} AND dp.user_id = ${userA})`,
        sql`EXISTS (SELECT 1 FROM ${duelParticipants} dp WHERE dp.duel_id = ${duels.id} AND dp.user_id = ${userB})`,
      ),
    );
  return row?.value ?? 0;
}

/**
 * Idempotent transactional settlement when a duel finishes.
 * Shared by normal completion and expired-duel sweeps.
 */
export async function settleFinishedDuel(
  tx: Tx,
  options: {
    duel: DuelRow;
    participants: ParticipantRow[];
    state: DuelState;
    now: Date;
  },
): Promise<void> {
  const { duel, participants, state, now } = options;
  if (state.status !== 'finished' || !state.result) return;

  // Idempotency guard: only one transaction ever settles a given duel.
  const [claimed] = await tx
    .update(duels)
    .set({ settledAt: now })
    .where(and(eq(duels.id, duel.id), sql`${duels.settledAt} IS NULL`))
    .returning({ id: duels.id });
  if (!claimed) return;

  const p0 = participants.find((p) => p.seat === 0);
  const p1 = participants.find((p) => p.seat === 1);
  if (!p0 || !p1) return;

  const isBotDuel = p0.kind === 'library_bot' || p1.kind === 'library_bot';
  const isRankedHuman = duel.isRanked && !isBotDuel && Boolean(p0.userId && p1.userId);
  // A ranked duel between friends has its own rating and stays out of the season.
  const betweenFriends = isRankedHuman && duel.ladder === 'friends';
  const seasonId =
    isRankedHuman && !betweenFriends
      ? (duel.seasonId ?? (await ensureActiveSeasonId(tx, now)))
      : null;

  // Lock stats & season rows in deterministic userId order to avoid deadlocks
  // when multiple duels involving the same players settle concurrently.
  const orderedUserIds = [p0.userId, p1.userId].filter((id): id is string => Boolean(id)).sort();
  const statsByUser = new Map<string, Awaited<ReturnType<typeof ensureLifetimeStats>>>();
  const seasonByUser = new Map<string, Awaited<ReturnType<typeof ensureSeasonStanding>>>();
  for (const uid of orderedUserIds) {
    statsByUser.set(uid, await ensureLifetimeStats(tx, uid));
    if (seasonId) {
      seasonByUser.set(uid, await ensureSeasonStanding(tx, seasonId, uid));
    }
  }
  const stats0 = p0.userId ? (statsByUser.get(p0.userId) ?? null) : null;
  const stats1 = p1.userId ? (statsByUser.get(p1.userId) ?? null) : null;
  const season0 = p0.userId ? (seasonByUser.get(p0.userId) ?? null) : null;
  const season1 = p1.userId ? (seasonByUser.get(p1.userId) ?? null) : null;

  const priorMatches24h =
    isRankedHuman && p0.userId && p1.userId
      ? await countRecentRankedMatches(tx, duel.id, p0.userId, p1.userId, duel.ladder, now)
      : 0;

  const standing = (stats: typeof stats0) =>
    betweenFriends
      ? {
          rating: stats?.friendRating ?? INITIAL_RATING,
          rankedPlayed: stats?.friendPlayed ?? 0,
        }
      : { rating: stats?.rating ?? INITIAL_RATING, rankedPlayed: stats?.rankedPlayed ?? 0 };

  // Lifetime ELO uses lifetime stats; seasonal standings evolve independently on season rating.
  const lifetimeOutcome = computeDuelProgression({
    isRanked: isRankedHuman,
    isBotDuel,
    result: state.result,
    turnsCompleted: state.history.length,
    priorMatches24h,
    seat0: standing(stats0),
    seat1: standing(stats1),
  });

  const seasonalOutcome =
    season0 && season1
      ? computeDuelProgression({
          isRanked: isRankedHuman,
          isBotDuel,
          result: state.result,
          turnsCompleted: state.history.length,
          priorMatches24h,
          seat0: { rating: season0.rating, rankedPlayed: season0.rankedPlayed },
          seat1: { rating: season1.rating, rankedPlayed: season1.rankedPlayed },
        })
      : null;

  const notices: NewNotification[] = [];
  for (const participant of [p0, p1]) {
    const seat = participant.seat as Seat;
    const seatOutcome = lifetimeOutcome.seats[seat];

    await tx
      .update(duelParticipants)
      .set({
        ratingBefore: seatOutcome.ratingBefore,
        ratingAfter: seatOutcome.ratingAfter,
        ratingDelta: seatOutcome.ratingDelta,
        xpEarned: seatOutcome.xpEarned,
      })
      .where(eq(duelParticipants.id, participant.id));

    if (!participant.userId) continue;

    const currentStats = seat === 0 ? stats0! : stats1!;
    const won = state.result.winner === seat;
    const draw = state.result.winner === null;
    const lost = !won && !draw;
    const nextStreak = won ? currentStats.currentStreak + 1 : draw ? currentStats.currentStreak : 0;

    const played = lifetimeOutcome.ratingApplied ? 1 : 0;
    const nextPeakRating = betweenFriends
      ? currentStats.peakRating
      : Math.max(currentStats.peakRating, seatOutcome.ratingAfter);
    const nextRankedPlayed = currentStats.rankedPlayed + (betweenFriends ? 0 : played);
    const nextWins = currentStats.wins + (won ? 1 : 0);
    const nextBestStreak = Math.max(currentStats.bestStreak, nextStreak);

    await tx
      .update(playerDuelStats)
      .set({
        ...(betweenFriends
          ? {
              friendRating: seatOutcome.ratingAfter,
              friendPeakRating: Math.max(currentStats.friendPeakRating, seatOutcome.ratingAfter),
              friendPlayed: currentStats.friendPlayed + played,
              friendWins: currentStats.friendWins + (won ? played : 0),
              friendLosses: currentStats.friendLosses + (lost ? played : 0),
              friendDraws: currentStats.friendDraws + (draw ? played : 0),
            }
          : {
              rating: seatOutcome.ratingAfter,
              peakRating: nextPeakRating,
              rankedPlayed: nextRankedPlayed,
            }),
        xp: currentStats.xp + seatOutcome.xpEarned,
        wins: nextWins,
        losses: currentStats.losses + (lost ? 1 : 0),
        draws: currentStats.draws + (draw ? 1 : 0),
        currentStreak: nextStreak,
        bestStreak: nextBestStreak,
      })
      .where(eq(playerDuelStats.userId, participant.userId));

    const earnedKeys = unlockedAchievementKeys({
      wins: nextWins,
      rankedPlayed: nextRankedPlayed,
      bestStreak: nextBestStreak,
      peakRating: nextPeakRating,
    });
    if (earnedKeys.length > 0) {
      const unlocked = await tx
        .insert(playerAchievements)
        .values(
          earnedKeys.map((achievementKey) => ({
            userId: participant.userId!,
            achievementKey,
            seasonId,
          })),
        )
        .onConflictDoNothing()
        .returning({ key: playerAchievements.achievementKey });
      for (const { key } of unlocked) {
        notices.push({
          recipientId: participant.userId,
          actorId: null,
          kind: 'achievement',
          data: { achievementKey: key },
        });
      }
    }

    // Against another reader, the result is worth a notification: the duel may have ended
    // on the clock while this player was away. Against the library, the player saw it end.
    const opponent = seat === 0 ? p1 : p0;
    if (!isBotDuel && opponent.userId) {
      notices.push({
        recipientId: participant.userId,
        actorId: opponent.userId,
        kind: 'duel_result',
        duelId: duel.id,
        data: { result: won ? 'won' : draw ? 'draw' : 'lost' },
      });
    }

    if (seasonId && seasonalOutcome) {
      const currentSeason = seat === 0 ? season0! : season1!;
      const sOutcome = seasonalOutcome.seats[seat];
      await tx
        .update(seasonStandings)
        .set({
          rating: sOutcome.ratingAfter,
          peakRating: Math.max(currentSeason.peakRating, sOutcome.ratingAfter),
          rankedPlayed: currentSeason.rankedPlayed + (seasonalOutcome.ratingApplied ? 1 : 0),
          xp: currentSeason.xp + sOutcome.xpEarned,
          wins: currentSeason.wins + (won ? 1 : 0),
          losses: currentSeason.losses + (lost ? 1 : 0),
          draws: currentSeason.draws + (draw ? 1 : 0),
        })
        .where(
          and(
            eq(seasonStandings.seasonId, seasonId),
            eq(seasonStandings.userId, participant.userId),
          ),
        );
    }
  }
  await notifyInTransaction(tx, notices);
  // Wins and active days count toward avatar frames.
  // In a savepoint: a failure here is logged and never undoes the duel's result.
  for (const uid of orderedUserIds) {
    await tx
      .transaction((savepoint) => syncFrames(savepoint, uid))
      .catch((error: unknown) => console.error('syncFrames failed', error));
  }
}

const SEASON_THEMES = [
  'موسم المعلّقات',
  'موسم المتنبي',
  'موسم القافية الذهبية',
  'موسم فرسان الديوان',
] as const;

/**
 * End the active season, open the next themed season, and soft-reset seasonal
 * ratings toward 1000 while preserving lifetime `player_duel_stats`.
 */
export async function rolloverSeason(
  db: ReturnType<typeof getDb>,
  now: Date = new Date(),
): Promise<{ endedSeasonSlug: string | null; newSeasonSlug: string; carriedPlayers: number }> {
  return db.transaction(async (tx) => {
    const [active] = await tx
      .select()
      .from(duelSeasons)
      .where(eq(duelSeasons.status, 'active'))
      .for('update')
      .limit(1);

    if (active) {
      await tx
        .update(duelSeasons)
        .set({ status: 'ended', endsAt: now })
        .where(eq(duelSeasons.id, active.id));
    }

    const [countRow] = await tx.select({ value: count() }).from(duelSeasons);
    const nextNum = (countRow?.value ?? 0) + 1;
    const nextTheme = SEASON_THEMES[(nextNum - 1) % SEASON_THEMES.length]!;
    const newSeasonSlug = `season-${nextNum}-${now.toISOString().slice(0, 10)}`;

    const [created] = await tx
      .insert(duelSeasons)
      .values({
        slug: newSeasonSlug,
        nameAr: nextTheme,
        status: 'active',
        startsAt: now,
        endsAt: new Date(now.getTime() + SEASON_DURATION_MS),
      })
      .returning();

    let carriedPlayers = 0;
    if (active) {
      const prevRows = await tx
        .select()
        .from(seasonStandings)
        .where(eq(seasonStandings.seasonId, active.id));
      // The season's champion, by the leaderboard's order, wears the crown.
      const champion = prevRows
        .filter((row) => row.rankedPlayed > 0)
        .sort((a, b) => b.rating - a.rating || b.wins - a.wins)[0];
      if (champion) await grantFrame(tx, champion.userId, 'crown', null);
      if (prevRows.length > 0) {
        await tx.insert(seasonStandings).values(
          prevRows.map((row) => {
            const softRating = Math.round(INITIAL_RATING + (row.rating - INITIAL_RATING) * 0.5);
            return {
              seasonId: created!.id,
              userId: row.userId,
              rating: softRating,
              peakRating: softRating,
              rankedPlayed: 0,
              xp: 0,
              wins: 0,
              losses: 0,
              draws: 0,
            };
          }),
        );
        carriedPlayers = prevRows.length;
      }
    }

    return {
      endedSeasonSlug: active?.slug ?? null,
      newSeasonSlug,
      carriedPlayers,
    };
  });
}
