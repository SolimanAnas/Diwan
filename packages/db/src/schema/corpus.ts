import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import {
  attributionConfidence,
  poemCompleteness,
  poemForm,
  rightsStatus,
  sourceKind,
  textOrigin,
  verificationStatus,
} from './enums';

/*
 * The poetry corpus.
 *
 * Trust rules encoded here:
 * - Every poem cites a source and records rights status, attribution confidence,
 *   and editorial verification status.
 * - Canonical text (sadr/ajuz) is stored exactly as entered. Search and matching
 *   use separate derived columns (*_norm, phonetic_key), never the canonical text.
 * - A poem can only be published if its rights allow it (public domain or licensed).
 */

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Literary periods (العصور). Reference data. */
export const eras = pgTable('eras', {
  slug: text().primaryKey(),
  nameAr: text().notNull().unique(),
  sortOrder: smallint().notNull().unique(),
  startYearCe: smallint(),
  endYearCe: smallint(),
});

/**
 * The classical meters (البحور). `pattern` (the تفعيلات of one hemistich) is
 * left empty until it is added with a citation in the editorial pass.
 */
export const meters = pgTable('meters', {
  slug: text().primaryKey(),
  nameAr: text().notNull().unique(),
  sortOrder: smallint().notNull().unique(),
  pattern: text(),
});

/** Poetic purposes (الأغراض). Reference data. */
export const themes = pgTable('themes', {
  slug: text().primaryKey(),
  nameAr: text().notNull().unique(),
  sortOrder: smallint().notNull().unique(),
});

/**
 * Where a text comes from, or where it was checked. `revision` pins an online
 * reference to an exact version (e.g. a wiki oldid) so the check is reproducible.
 */
export const sources = pgTable('sources', {
  id: uuid().primaryKey().defaultRandom(),
  importKey: text().unique(),
  kind: sourceKind().notNull(),
  title: text().notNull(),
  authorOrEditor: text(),
  publisher: text(),
  publishedYear: text(),
  edition: text(),
  url: text(),
  revision: text(),
  accessedOn: text(),
  /** Licence of the source itself, e.g. "CC BY-SA 4.0" for an online transcription. */
  license: text(),
  rightsStatus: rightsStatus().notNull(),
  notes: text(),
  ...timestamps,
});

export const poets = pgTable(
  'poets',
  {
    id: uuid().primaryKey().defaultRandom(),
    importKey: text().unique(),
    slug: text().notNull().unique(),
    /** The name people know the poet by, e.g. المتنبي. */
    nameAr: text().notNull(),
    fullNameAr: text(),
    nameNorm: text().notNull(),
    eraSlug: text().references(() => eras.slug),
    birthYearCe: smallint(),
    deathYearCe: smallint(),
    birthYearAh: smallint(),
    deathYearAh: smallint(),
    /** The biography's lead paragraph; the sections below only exist alongside it. */
    bioAr: text(),
    bioLifeAr: text(),
    bioPoetryAr: text(),
    /** The epithet the poet is known by, e.g. مالئ الدنيا وشاغل الناس. */
    epithet: text(),
    birthplace: text(),
    knownFor: text().array(),
    /** 0 = best known. Orders the Poet of the Day pool. */
    fameRank: smallint(),
    bioSourceId: uuid().references(() => sources.id),
    verificationStatus: verificationStatus().notNull().default('unreviewed'),
    ...timestamps,
  },
  (t) => [
    index('poets_name_norm_trgm_idx').using('gin', t.nameNorm.op('gin_trgm_ops')),
    index('poets_era_idx').on(t.eraSlug),
    check('poets_bio_has_source', sql`${t.bioAr} IS NULL OR ${t.bioSourceId} IS NOT NULL`),
    check(
      'poets_bio_parts_need_bio',
      sql`${t.bioAr} IS NOT NULL OR (${t.bioLifeAr} IS NULL AND ${t.bioPoetryAr} IS NULL)`,
    ),
  ],
);

export const poems = pgTable(
  'poems',
  {
    id: uuid().primaryKey().defaultRandom(),
    importKey: text().unique(),
    /** Stable, readable identifier used in URLs (/poems/<slug>). */
    slug: text().notNull().unique(),
    /** Null when the poet is unknown (مجهول القائل). */
    poetId: uuid().references(() => poets.id, { onDelete: 'restrict' }),
    /** Many classical poems have no title and are known by their first hemistich. */
    titleAr: text(),
    titleNorm: text(),
    form: poemForm().notNull().default('classical'),
    meterSlug: text().references(() => meters.slug),
    rhymeLetter: text(),
    completeness: poemCompleteness().notNull().default('excerpt'),
    sourceId: uuid()
      .notNull()
      .references(() => sources.id, { onDelete: 'restrict' }),
    /** Page, volume, section, or anchor inside the source. */
    sourceLocator: text(),
    textOrigin: textOrigin().notNull(),
    rightsStatus: rightsStatus().notNull(),
    rightsNote: text(),
    attributionConfidence: attributionConfidence().notNull(),
    verificationStatus: verificationStatus().notNull().default('unreviewed'),
    verifiedAt: timestamp({ withTimezone: true }),
    verificationNote: text(),
    editorialNote: text(),
    isPublished: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    index('poems_poet_idx').on(t.poetId),
    index('poems_meter_idx').on(t.meterSlug),
    index('poems_rhyme_letter_idx').on(t.rhymeLetter),
    index('poems_title_norm_trgm_idx').using('gin', t.titleNorm.op('gin_trgm_ops')),
    check(
      'poems_published_rights',
      sql`NOT ${t.isPublished} OR ${t.rightsStatus} IN ('public_domain', 'licensed')`,
    ),
    check(
      'poems_verified_has_date',
      sql`${t.verificationStatus} <> 'verified' OR ${t.verifiedAt} IS NOT NULL`,
    ),
    check(
      'poems_unknown_poet_attribution',
      sql`${t.poetId} IS NOT NULL OR ${t.attributionConfidence} = 'unknown'`,
    ),
    check('poems_rhyme_letter_single', sql`char_length(${t.rhymeLetter}) = 1`),
  ],
);

export const poemThemes = pgTable(
  'poem_themes',
  {
    poemId: uuid()
      .notNull()
      .references(() => poems.id, { onDelete: 'cascade' }),
    themeSlug: text()
      .notNull()
      .references(() => themes.slug),
  },
  (t) => [primaryKey({ columns: [t.poemId, t.themeSlug] })],
);

export const verses = pgTable(
  'verses',
  {
    id: uuid().primaryKey().defaultRandom(),
    poemId: uuid()
      .notNull()
      .references(() => poems.id, { onDelete: 'cascade' }),
    /** Order within the stored text of the poem (1-based). */
    position: smallint().notNull(),
    /** Line number in the cited source, when known. */
    sourceLine: smallint(),
    /** Canonical text, exactly as entered (may carry diacritics). Never normalised. */
    sadr: text().notNull(),
    /** Null for single-line forms (e.g. تفعيلة lines). */
    ajuz: text(),
    sadrNorm: text().notNull(),
    ajuzNorm: text(),
    /** Whole verse, normalised for search. */
    textNorm: text().notNull(),
    /** Lossy sounds-like key used only for recognition candidate retrieval. */
    phoneticKey: text().notNull(),
    /** First letter's comparison class (e.g. أ → ا). */
    firstLetter: text().notNull(),
    rhymeLetter: text(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('verses_poem_position_idx').on(t.poemId, t.position),
    index('verses_text_norm_trgm_idx').using('gin', t.textNorm.op('gin_trgm_ops')),
    index('verses_phonetic_trgm_idx').using('gin', t.phoneticKey.op('gin_trgm_ops')),
    index('verses_first_letter_idx').on(t.firstLetter),
    index('verses_rhyme_letter_idx').on(t.rhymeLetter),
    check('verses_position_positive', sql`${t.position} >= 1`),
    check('verses_first_letter_single', sql`char_length(${t.firstLetter}) = 1`),
    check('verses_rhyme_letter_single', sql`char_length(${t.rhymeLetter}) = 1`),
    check('verses_ajuz_norm_consistent', sql`(${t.ajuz} IS NULL) = (${t.ajuzNorm} IS NULL)`),
  ],
);

/** Alternative readings (روايات) of a verse, each with its own source. */
export const verseVariants = pgTable(
  'verse_variants',
  {
    id: uuid().primaryKey().defaultRandom(),
    verseId: uuid()
      .notNull()
      .references(() => verses.id, { onDelete: 'cascade' }),
    sadr: text().notNull(),
    ajuz: text(),
    textNorm: text().notNull(),
    sourceId: uuid()
      .notNull()
      .references(() => sources.id, { onDelete: 'restrict' }),
    note: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('verse_variants_verse_idx').on(t.verseId),
    index('verse_variants_text_norm_trgm_idx').using('gin', t.textNorm.op('gin_trgm_ops')),
  ],
);
