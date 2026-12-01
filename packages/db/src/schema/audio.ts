import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { verses } from './corpus';
import {
  audioPurpose,
  audioStatus,
  audioVisibility,
  recognitionDecision,
  transcriptSource,
} from './enums';
import { consents } from './identity';

/**
 * A recorded clip. Audio is private: it lives in private storage and is only
 * streamed by the app after checking who is asking. Every clip is linked to
 * the consent it was recorded under. `deleteAfter` drives the retention job.
 */
export const audioAssets = pgTable(
  'audio_assets',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: audioPurpose().notNull(),
    storageKey: text().notNull().unique(),
    mimeType: text().notNull(),
    byteSize: integer(),
    durationMs: integer(),
    status: audioStatus().notNull().default('pending_upload'),
    visibility: audioVisibility().notNull().default('private'),
    consentId: uuid()
      .notNull()
      .references(() => consents.id, { onDelete: 'restrict' }),
    deleteAfter: timestamp({ withTimezone: true }),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('audio_assets_owner_idx').on(t.ownerId, t.createdAt),
    index('audio_assets_retention_idx')
      .on(t.deleteAfter)
      .where(sql`${t.deletedAt} IS NULL`),
    check('audio_assets_size_positive', sql`${t.byteSize} IS NULL OR ${t.byteSize} > 0`),
    check('audio_assets_duration_positive', sql`${t.durationMs} IS NULL OR ${t.durationMs} > 0`),
  ],
);

/**
 * Speech-recognition output or a user's correction of it. The raw provider
 * response is kept for auditing disputes and for evaluating providers.
 */
export const transcripts = pgTable(
  'transcripts',
  {
    id: uuid().primaryKey().defaultRandom(),
    audioAssetId: uuid()
      .notNull()
      .references(() => audioAssets.id, { onDelete: 'cascade' }),
    source: transcriptSource().notNull(),
    /** Provider id, e.g. "mock"; null for user corrections. */
    provider: text(),
    providerModel: text(),
    text: text().notNull(),
    textNorm: text().notNull(),
    confidence: real(),
    latencyMs: integer(),
    raw: jsonb(),
    /** For a user correction: the transcript it corrects. */
    correctsId: uuid().references((): AnyPgColumn => transcripts.id, { onDelete: 'set null' }),
    /** True when produced by the development mock — never presented as real recognition. */
    isMock: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('transcripts_audio_idx').on(t.audioAssetId),
    check(
      'transcripts_confidence_range',
      sql`${t.confidence} IS NULL OR (${t.confidence} >= 0 AND ${t.confidence} <= 1)`,
    ),
    check('transcripts_provider_for_asr', sql`${t.source} <> 'asr' OR ${t.provider} IS NOT NULL`),
  ],
);

/** The result of matching a transcript against the corpus. */
export const recognitionResults = pgTable(
  'recognition_results',
  {
    id: uuid().primaryKey().defaultRandom(),
    transcriptId: uuid()
      .notNull()
      .references(() => transcripts.id, { onDelete: 'cascade' }),
    matcherVersion: text().notNull(),
    decision: recognitionDecision().notNull(),
    confidence: real().notNull(),
    bestVerseId: uuid().references(() => verses.id, { onDelete: 'set null' }),
    /** Ranked candidates: [{ verseId, score, signals }]. */
    candidates: jsonb()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('recognition_results_transcript_idx').on(t.transcriptId),
    check(
      'recognition_results_confidence_range',
      sql`${t.confidence} >= 0 AND ${t.confidence} <= 1`,
    ),
    check(
      'recognition_results_match_has_verse',
      sql`${t.decision} NOT IN ('verified', 'likely') OR ${t.bestVerseId} IS NOT NULL`,
    ),
  ],
);
