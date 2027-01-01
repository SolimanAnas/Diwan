import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { duelMode } from './enums';

/**
 * Ranked seasons (6–8 weeks). Seasonal ratings live in `season_standings` and
 * reset/soft-reset between seasons, while lifetime records in
 * `player_duel_stats` are preserved permanently.
 */
export const duelSeasons = pgTable(
  'duel_seasons',
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: text().notNull().unique(),
    nameAr: text().notNull(),
    status: text().notNull().default('active'),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('duel_seasons_status_known', sql`${t.status} IN ('upcoming', 'active', 'ended')`)],
);

/**
 * Lifetime career statistics for a player across all seasons.
 */
export const playerDuelStats = pgTable(
  'player_duel_stats',
  {
    userId: text()
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer().notNull().default(1000),
    peakRating: integer().notNull().default(1000),
    rankedPlayed: integer().notNull().default(0),
    xp: integer().notNull().default(0),
    wins: integer().notNull().default(0),
    losses: integer().notNull().default(0),
    draws: integer().notNull().default(0),
    currentStreak: integer().notNull().default(0),
    bestStreak: integer().notNull().default(0),
    /** Ranked duels between friends, kept apart from the rating above. */
    friendRating: integer().notNull().default(1000),
    friendPeakRating: integer().notNull().default(1000),
    friendPlayed: integer().notNull().default(0),
    friendWins: integer().notNull().default(0),
    friendLosses: integer().notNull().default(0),
    friendDraws: integer().notNull().default(0),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index('player_duel_stats_rating_idx').on(t.rating)],
);

/**
 * Per-season competitive standings, separated from lifetime `player_duel_stats`.
 */
export const seasonStandings = pgTable(
  'season_standings',
  {
    seasonId: uuid()
      .notNull()
      .references(() => duelSeasons.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer().notNull().default(1000),
    peakRating: integer().notNull().default(1000),
    rankedPlayed: integer().notNull().default(0),
    xp: integer().notNull().default(0),
    wins: integer().notNull().default(0),
    losses: integer().notNull().default(0),
    draws: integer().notNull().default(0),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.seasonId, t.userId] }),
    index('season_standings_leaderboard_idx').on(t.seasonId, t.rating),
  ],
);

/**
 * Persistent ranked matchmaking queue. One row per player (`userId` unique)
 * so a player can never enter duplicate or concurrent ranked queue slots.
 */
export const duelQueue = pgTable(
  'duel_queue',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    mode: duelMode().notNull(),
    rating: integer().notNull().default(1000),
    status: text().notNull().default('waiting'),
    duelId: uuid(),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lastHeartbeatAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    matchedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('duel_queue_waiting_idx')
      .on(t.mode, t.rating, t.joinedAt)
      .where(sql`${t.status} = 'waiting'`),
    index('duel_queue_expires_idx')
      .on(t.expiresAt)
      .where(sql`${t.status} = 'waiting'`),
    uniqueIndex('duel_queue_user_waiting_idx')
      .on(t.userId)
      .where(sql`${t.status} = 'waiting'`),
    check(
      'duel_queue_status_known',
      sql`${t.status} IN ('waiting', 'matched', 'cancelled', 'expired')`,
    ),
    check('duel_queue_matched_has_duel', sql`${t.status} <> 'matched' OR ${t.duelId} IS NOT NULL`),
  ],
);

/**
 * Unlocked competitive & participation achievements per player.
 */
export const playerAchievements = pgTable(
  'player_achievements',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    achievementKey: text().notNull(),
    seasonId: uuid().references(() => duelSeasons.id, { onDelete: 'set null' }),
    unlockedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('player_achievements_user_key_idx').on(t.userId, t.achievementKey)],
);
