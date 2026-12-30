import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { audioAssets, recognitionResults, transcripts } from './audio';
import { users } from './auth';
import { verses } from './corpus';
import { duelSeasons } from './progression';
import {
  duelLadder,
  duelMode,
  duelStatus,
  duelVisibility,
  participantKind,
  participantResult,
  turnVerdict,
} from './enums';

/*
 * السجال. The rules live in a pure engine package; these tables persist its
 * state. `duel_events` is the append-only log the engine state can be rebuilt
 * from. It also drives reconnection (resume from the last seen sequence
 * number), audits, disputes, and recaps.
 */

export const duels = pgTable(
  'duels',
  {
    id: uuid().primaryKey().defaultRandom(),
    mode: duelMode().notNull(),
    /** House rules, validated by the engine (letter equivalences, timers, strikes). */
    rules: jsonb()
      .notNull()
      .default(sql`'{}'::jsonb`),
    visibility: duelVisibility().notNull().default('private'),
    /** True for human competitive duels that affect rating; bot/casual duels are false. */
    isRanked: boolean().notNull().default(false),
    /** The rating a ranked duel moves. A duel started with a friend never moves the main one. */
    ladder: duelLadder().notNull().default('matchmaking'),
    seasonId: uuid().references(() => duelSeasons.id, { onDelete: 'set null' }),
    /** Non-null once competitive progression (rating/XP) has been settled for this duel. */
    settledAt: timestamp({ withTimezone: true }),
    /** Unguessable code for private invite links. */
    inviteCode: text().unique(),
    /** A duel sent to one reader (تحداك …): only they can accept it. */
    invitedUserId: text().references(() => users.id, { onDelete: 'set null' }),
    /** The invitation lapses at this time if nobody has accepted it. */
    inviteExpiresAt: timestamp({ withTimezone: true }),
    status: duelStatus().notNull().default('lobby'),
    createdBy: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    engineVersion: text().notNull(),
    /** Latest engine snapshot (a cache: the event log is the source of truth). */
    state: jsonb(),
    lastEventSeq: integer().notNull().default(0),
    /** When the current phase expires (from the engine state), for timers and sweeps. */
    deadlineAt: timestamp({ withTimezone: true }),
    startedAt: timestamp({ withTimezone: true }),
    endedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('duels_status_idx').on(t.status, t.createdAt),
    index('duels_created_by_idx').on(t.createdBy, t.createdAt),
    index('duels_pending_invite_idx')
      .on(t.invitedUserId, t.inviteExpiresAt)
      .where(sql`${t.status} = 'lobby' AND ${t.invitedUserId} IS NOT NULL`),
    index('duels_deadline_idx')
      .on(t.deadlineAt)
      .where(sql`${t.status} = 'active'`),
    check(
      'duels_private_has_invite',
      sql`${t.visibility} <> 'private' OR ${t.inviteCode} IS NOT NULL`,
    ),
  ],
);

export const duelParticipants = pgTable(
  'duel_participants',
  {
    id: uuid().primaryKey().defaultRandom(),
    duelId: uuid()
      .notNull()
      .references(() => duels.id, { onDelete: 'cascade' }),
    /** Null only for the library bot. */
    userId: text().references(() => users.id, { onDelete: 'set null' }),
    kind: participantKind().notNull(),
    seat: smallint().notNull(),
    strikes: smallint().notNull().default(0),
    score: integer().notNull().default(0),
    result: participantResult(),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp({ withTimezone: true }),
    /**
     * This player agreed to publish the duel's recap. The recap is public only
     * while every human player has agreed; withdrawing makes it private again.
     */
    recapConsentAt: timestamp({ withTimezone: true }),
    /** The public recap may include this player's recordings (needs public-sharing consent too). */
    recapIncludeAudio: boolean().notNull().default(false),
    /** The practice opponent's level (easy, medium, hard); null for people. */
    botLevel: text(),
    /** Persisted progression snapshot settled when the duel ends. */
    ratingBefore: integer(),
    ratingAfter: integer(),
    ratingDelta: integer(),
    xpEarned: integer(),
  },
  (t) => [
    uniqueIndex('duel_participants_seat_idx').on(t.duelId, t.seat),
    uniqueIndex('duel_participants_user_idx')
      .on(t.duelId, t.userId)
      .where(sql`${t.userId} IS NOT NULL`),
    index('duel_participants_user_history_idx').on(t.userId, t.joinedAt),
    check(
      'duel_participants_bot_has_no_user',
      sql`${t.kind} <> 'library_bot' OR ${t.userId} IS NULL`,
    ),
    check('duel_participants_strikes_nonnegative', sql`${t.strikes} >= 0`),
    check('duel_participants_bot_level', sql`(${t.kind} = 'library_bot') OR ${t.botLevel} IS NULL`),
    check(
      'duel_participants_bot_level_known',
      sql`${t.botLevel} IS NULL OR ${t.botLevel} IN ('easy', 'medium', 'hard')`,
    ),
  ],
);

export const duelTurns = pgTable(
  'duel_turns',
  {
    id: uuid().primaryKey().defaultRandom(),
    duelId: uuid()
      .notNull()
      .references(() => duels.id, { onDelete: 'cascade' }),
    turnNumber: integer().notNull(),
    participantId: uuid()
      .notNull()
      .references(() => duelParticipants.id, { onDelete: 'cascade' }),
    /** The letter the verse had to begin with (comparison class), if any. */
    requiredLetter: text(),
    audioAssetId: uuid().references(() => audioAssets.id, { onDelete: 'set null' }),
    transcriptId: uuid().references(() => transcripts.id, { onDelete: 'set null' }),
    recognitionId: uuid().references(() => recognitionResults.id, { onDelete: 'set null' }),
    /**
     * Corpus verse the turn counted as: set only for a valid turn whose text
     * was identified as a verified corpus verse (heard unedited, recited by
     * the library bot, or typed and then accepted on review).
     */
    verseId: uuid().references(() => verses.id, { onDelete: 'set null' }),
    /** Final text of the turn after any correction. */
    submittedText: text(),
    /**
     * Where the final text came from: speech (unedited transcript), corrected
     * (typed over a transcript), typed (no recording), library (the bot).
     */
    textSource: text(),
    /** How the verse was reviewed: accepted, challenged, expired, library_bot; null if not reviewed. */
    reviewOutcome: text(),
    verdict: turnVerdict().notNull().default('pending'),
    verdictReason: text(),
    deadlineAt: timestamp({ withTimezone: true }).notNull(),
    submittedAt: timestamp({ withTimezone: true }),
    resolvedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('duel_turns_number_idx').on(t.duelId, t.turnNumber),
    check('duel_turns_number_positive', sql`${t.turnNumber} >= 1`),
    check(
      'duel_turns_required_letter_single',
      sql`${t.requiredLetter} IS NULL OR char_length(${t.requiredLetter}) = 1`,
    ),
    check(
      'duel_turns_text_source_known',
      sql`${t.textSource} IS NULL OR ${t.textSource} IN ('speech', 'corrected', 'typed', 'library')`,
    ),
    check(
      'duel_turns_review_outcome_known',
      sql`${t.reviewOutcome} IS NULL OR ${t.reviewOutcome} IN ('accepted', 'challenged', 'expired', 'library_bot')`,
    ),
    // Only a valid turn can be attributed to a corpus verse.
    check('duel_turns_verse_only_when_valid', sql`${t.verseId} IS NULL OR ${t.verdict} = 'valid'`),
    // Typed or corrected text never counts without a review.
    check(
      'duel_turns_typed_text_reviewed',
      sql`${t.verdict} <> 'valid' OR ${t.textSource} IS NULL OR ${t.textSource} IN ('speech', 'library') OR coalesce(${t.reviewOutcome}, '') IN ('accepted', 'expired', 'library_bot')`,
    ),
  ],
);

/** Append-only event log, ordered by `seq` within a duel. */
export const duelEvents = pgTable(
  'duel_events',
  {
    duelId: uuid()
      .notNull()
      .references(() => duels.id, { onDelete: 'cascade' }),
    seq: integer().notNull(),
    type: text().notNull(),
    payload: jsonb()
      .notNull()
      .default(sql`'{}'::jsonb`),
    actorParticipantId: uuid().references(() => duelParticipants.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.duelId, t.seq] }),
    check('duel_events_seq_positive', sql`${t.seq} >= 1`),
  ],
);
