import 'server-only';
import { avatarUrlFor } from '@/lib/avatar';
import { schema } from '@workspace/db';
import { INITIAL_RATING, type DuelMode } from '@workspace/duel-engine';
import { and, count, desc, eq, gt, inArray, isNotNull, sql } from 'drizzle-orm';
import { getDb } from '../db';
import { ACHIEVEMENT_MAP, type AchievementDef } from './achievements';
import { BOT_PROFILES, type BotLevel } from './shared';

const {
  duelParticipants,
  duelSeasons,
  duels,
  playerAchievements,
  playerDuelStats,
  profiles,
  seasonStandings,
} = schema;

export interface RecentDuelEntry {
  id: string;
  mode: DuelMode;
  isRanked: boolean;
  betweenFriends: boolean;
  opponentName: string;
  opponentIsBot: boolean;
  result: 'won' | 'lost' | 'draw' | 'abandoned' | null;
  ratingDelta: number | null;
  xpEarned: number | null;
  endedAt: Date | null;
  recapVisible: boolean;
}

export interface PlayerDuelCareer {
  rating: number;
  peakRating: number;
  rankedPlayed: number;
  /** Ranked duels between friends, kept apart; null before the first one. */
  friendRating: number | null;
  xp: number;
  wins: number;
  losses: number;
  draws: number;
  totalDuels: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  favoriteMode: DuelMode | null;
  achievements: (AchievementDef & { unlockedAt: Date })[];
  recentDuels: RecentDuelEntry[];
}

export async function getPlayerDuelCareer(
  userId: string,
  viewerId: string | null,
): Promise<PlayerDuelCareer> {
  const db = getDb();

  const [[stats], modeCounts, achievementRows, myParticipations] = await Promise.all([
    db.select().from(playerDuelStats).where(eq(playerDuelStats.userId, userId)).limit(1),
    db
      .select({ mode: duels.mode, total: count() })
      .from(duelParticipants)
      .innerJoin(duels, eq(duels.id, duelParticipants.duelId))
      .where(and(eq(duelParticipants.userId, userId), eq(duels.status, 'finished')))
      .groupBy(duels.mode)
      .orderBy(desc(count()))
      .limit(1),
    db
      .select({
        key: playerAchievements.achievementKey,
        unlockedAt: playerAchievements.unlockedAt,
      })
      .from(playerAchievements)
      .where(eq(playerAchievements.userId, userId))
      .orderBy(desc(playerAchievements.unlockedAt)),
    db
      .select({
        duelId: duels.id,
        mode: duels.mode,
        isRanked: duels.isRanked,
        ladder: duels.ladder,
        endedAt: duels.endedAt,
        seat: duelParticipants.seat,
        result: duelParticipants.result,
        ratingDelta: duelParticipants.ratingDelta,
        xpEarned: duelParticipants.xpEarned,
      })
      .from(duelParticipants)
      .innerJoin(duels, eq(duels.id, duelParticipants.duelId))
      .where(
        and(
          eq(duelParticipants.userId, userId),
          eq(duels.status, 'finished'),
          isNotNull(duels.endedAt),
        ),
      )
      .orderBy(desc(duels.endedAt))
      .limit(10),
  ]);

  const duelIds = myParticipations.map((p) => p.duelId);
  const allParticipants =
    duelIds.length === 0
      ? []
      : await db
          .select({
            duelId: duelParticipants.duelId,
            seat: duelParticipants.seat,
            kind: duelParticipants.kind,
            botLevel: duelParticipants.botLevel,
            recapConsentAt: duelParticipants.recapConsentAt,
            displayName: profiles.displayName,
          })
          .from(duelParticipants)
          .leftJoin(profiles, eq(profiles.userId, duelParticipants.userId))
          .where(inArray(duelParticipants.duelId, duelIds));

  const recentDuels: RecentDuelEntry[] = myParticipations.map((mine) => {
    const peers = allParticipants.filter((p) => p.duelId === mine.duelId);
    const opp = peers.find((p) => p.seat !== mine.seat);
    const isBot = opp?.kind === 'library_bot';
    const opponentName = opp
      ? isBot
        ? (BOT_PROFILES[(opp.botLevel as BotLevel) ?? 'medium']?.name ?? 'المُساجِل')
        : (opp.displayName ?? 'قارئ')
      : 'قارئ';
    const isPublicRecap = peers
      .filter((p) => p.kind === 'human')
      .every((p) => p.recapConsentAt !== null);

    return {
      id: mine.duelId,
      mode: mine.mode,
      isRanked: mine.isRanked,
      betweenFriends: mine.isRanked && mine.ladder === 'friends',
      opponentName,
      opponentIsBot: Boolean(isBot),
      result: mine.result,
      ratingDelta: mine.ratingDelta,
      xpEarned: mine.xpEarned,
      endedAt: mine.endedAt,
      recapVisible: isPublicRecap || viewerId === userId,
    };
  });

  const wins = stats?.wins ?? 0;
  const losses = stats?.losses ?? 0;
  const draws = stats?.draws ?? 0;
  const totalDuels = wins + losses + draws;

  return {
    rating: stats?.rating ?? INITIAL_RATING,
    peakRating: stats?.peakRating ?? INITIAL_RATING,
    rankedPlayed: stats?.rankedPlayed ?? 0,
    friendRating: stats && stats.friendPlayed > 0 ? stats.friendRating : null,
    xp: stats?.xp ?? 0,
    wins,
    losses,
    draws,
    totalDuels,
    winRate: totalDuels > 0 ? Math.round((wins / totalDuels) * 100) : 0,
    currentStreak: stats?.currentStreak ?? 0,
    bestStreak: stats?.bestStreak ?? 0,
    favoriteMode: modeCounts[0]?.mode ?? null,
    achievements: achievementRows
      .map((row) => {
        const def = ACHIEVEMENT_MAP.get(row.key);
        return def ? { ...def, unlockedAt: row.unlockedAt } : null;
      })
      .filter((a): a is AchievementDef & { unlockedAt: Date } => a !== null),
    recentDuels,
  };
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  rating: number;
  peakRating: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  xp: number;
}

export interface LeaderboardData {
  season: { nameAr: string; slug: string; endsAt: Date } | null;
  entries: LeaderboardEntry[];
}

export async function getLeaderboard(
  scope: 'season' | 'alltime' | 'friends' = 'season',
  limit = 50,
): Promise<LeaderboardData> {
  const db = getDb();
  const [activeSeason] = await db
    .select({
      id: duelSeasons.id,
      nameAr: duelSeasons.nameAr,
      slug: duelSeasons.slug,
      endsAt: duelSeasons.endsAt,
    })
    .from(duelSeasons)
    .where(eq(duelSeasons.status, 'active'))
    .limit(1);

  if (scope === 'season' && activeSeason) {
    const rows = await db
      .select({
        userId: seasonStandings.userId,
        handle: profiles.handle,
        displayName: profiles.displayName,
        avatarAt: profiles.avatarUpdatedAt,
        rating: seasonStandings.rating,
        peakRating: seasonStandings.peakRating,
        wins: seasonStandings.wins,
        losses: seasonStandings.losses,
        draws: seasonStandings.draws,
        xp: seasonStandings.xp,
      })
      .from(seasonStandings)
      .innerJoin(profiles, eq(profiles.userId, seasonStandings.userId))
      .where(eq(seasonStandings.seasonId, activeSeason.id))
      .orderBy(desc(seasonStandings.rating), desc(seasonStandings.wins))
      .limit(limit);

    return {
      season: { nameAr: activeSeason.nameAr, slug: activeSeason.slug, endsAt: activeSeason.endsAt },
      entries: rows.map(({ avatarAt, ...row }, idx) => {
        const total = row.wins + row.losses + row.draws;
        return {
          ...row,
          avatarUrl: avatarUrlFor(row.userId, avatarAt),
          rank: idx + 1,
          winRate: total > 0 ? Math.round((row.wins / total) * 100) : 0,
        };
      }),
    };
  }

  const friends = scope === 'friends';
  const rating = friends ? playerDuelStats.friendRating : playerDuelStats.rating;
  const won = friends ? playerDuelStats.friendWins : playerDuelStats.wins;
  const rows = await db
    .select({
      userId: playerDuelStats.userId,
      handle: profiles.handle,
      displayName: profiles.displayName,
      avatarAt: profiles.avatarUpdatedAt,
      rating,
      peakRating: friends ? playerDuelStats.friendPeakRating : playerDuelStats.peakRating,
      wins: won,
      losses: friends ? playerDuelStats.friendLosses : playerDuelStats.losses,
      draws: friends ? playerDuelStats.friendDraws : playerDuelStats.draws,
      xp: playerDuelStats.xp,
    })
    .from(playerDuelStats)
    .innerJoin(profiles, eq(profiles.userId, playerDuelStats.userId))
    // Recording points can create a stats row for someone who never dueled: not a competitor.
    .where(
      friends
        ? gt(playerDuelStats.friendPlayed, 0)
        : sql`${playerDuelStats.rankedPlayed} > 0 OR ${playerDuelStats.wins} + ${playerDuelStats.losses} + ${playerDuelStats.draws} > 0`,
    )
    .orderBy(desc(rating), desc(won))
    .limit(limit);

  return {
    season: activeSeason
      ? { nameAr: activeSeason.nameAr, slug: activeSeason.slug, endsAt: activeSeason.endsAt }
      : null,
    entries: rows.map(({ avatarAt, ...row }, idx) => {
      const total = row.wins + row.losses + row.draws;
      return {
        ...row,
        avatarUrl: avatarUrlFor(row.userId, avatarAt),
        rank: idx + 1,
        winRate: total > 0 ? Math.round((row.wins / total) * 100) : 0,
      };
    }),
  };
}
