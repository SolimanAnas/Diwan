import {
  containsArabic,
  firstLetter,
  isArabicLetter,
  normalizeForSearch,
  phoneticKey,
} from '@workspace/arabic';
import { eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from './client';
import type { LibraryIds } from './library-records';
import { poems, poets, sources, verses } from './schema';

/*
 * Corpus import: the single path by which poetry enters the database.
 *
 * 1. `parseCorpusFile` checks the shape of an import file (unknown keys rejected).
 * 2. `validateCorpus` enforces the trust and rights policy (docs/corpus-and-rights.md).
 * 3. `importCorpus` upserts everything idempotently, keyed by stable import keys,
 *    and derives the search and matching columns from canonical text.
 */

const key = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u, 'keys are lowercase-kebab-case');
const isoDate = z.iso.date();
const arabicText = z.string().trim().min(1).refine(containsArabic, 'must contain Arabic text');
const singleArabicLetter = z
  .string()
  .refine((value) => [...value].length === 1 && isArabicLetter(value), 'one Arabic letter');

const sourceSchema = z.strictObject({
  key,
  kind: z.enum(['print_edition', 'manuscript', 'digital_reference', 'license_agreement']),
  title: z.string().trim().min(1),
  authorOrEditor: z.string().trim().min(1).optional(),
  publisher: z.string().trim().min(1).optional(),
  publishedYear: z.string().trim().min(1).optional(),
  edition: z.string().trim().min(1).optional(),
  url: z.url({ protocol: /^https$/u }).optional(),
  revision: z.string().trim().min(1).optional(),
  accessedOn: isoDate.optional(),
  license: z.string().trim().min(1).optional(),
  rightsStatus: z.enum(['public_domain', 'licensed', 'unknown']),
  notes: z.string().trim().min(1).optional(),
});

const poetSchema = z.strictObject({
  key,
  slug: key,
  nameAr: arabicText,
  fullNameAr: arabicText.optional(),
  era: key.optional(),
  birthYearCe: z.int().optional(),
  deathYearCe: z.int().optional(),
  birthYearAh: z.int().optional(),
  deathYearAh: z.int().optional(),
});

const verseSchema = z.strictObject({
  sadr: arabicText,
  ajuz: arabicText.optional(),
  sourceLine: z.int().positive().optional(),
});

const poemSchema = z.strictObject({
  key,
  /** URL slug; defaults to the key. Keep it stable once published (links depend on it). */
  slug: key.optional(),
  /** Poet key, or omitted when the poet is unknown. */
  poet: key.optional(),
  titleAr: arabicText.optional(),
  form: z.enum(['classical', 'tafila', 'other']),
  meter: key.optional(),
  rhymeLetter: singleArabicLetter.optional(),
  completeness: z.enum(['complete', 'excerpt']),
  source: key,
  sourceLocator: z.string().trim().min(1).optional(),
  textOrigin: z.enum(['source_transcription', 'editorial_transcription']),
  rightsStatus: z.enum(['public_domain', 'licensed', 'unknown']),
  rightsNote: z.string().trim().min(1).optional(),
  attributionConfidence: z.enum(['established', 'attributed', 'disputed', 'unknown']),
  verification: z.strictObject({
    status: z.enum(['unreviewed', 'verified', 'needs_correction', 'rejected']),
    date: isoDate.optional(),
    note: z.string().trim().min(1).optional(),
  }),
  editorialNote: z.string().trim().min(1).optional(),
  publish: z.boolean(),
  verses: z.array(verseSchema).min(1),
});

export const corpusFileSchema = z.strictObject({
  sources: z.array(sourceSchema),
  poets: z.array(poetSchema),
  poems: z.array(poemSchema),
});

export type CorpusFile = z.infer<typeof corpusFileSchema>;

export interface ReferenceKeys {
  readonly eras: ReadonlySet<string>;
  readonly meters: ReadonlySet<string>;
}

/** Parse an import file, reporting every problem with its path. */
export function parseCorpusFile(input: unknown, label = 'corpus file'): CorpusFile {
  const result = corpusFileSchema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid ${label}:\n${issues}`);
  }
  return result.data;
}

/**
 * Narrow a corpus to the named poems and only the poets and sources they cite, so one batch can
 * be imported without re-upserting the rest of its file. Throws for a key the corpus lacks.
 */
export function selectPoems(corpus: CorpusFile, poemKeys: readonly string[]): CorpusFile {
  const wanted = new Set(poemKeys);
  const poems = corpus.poems.filter((poem) => wanted.has(poem.key));
  const missing = poemKeys.filter((key) => !poems.some((poem) => poem.key === key));
  if (missing.length > 0) throw new Error(`Poems not in this corpus: ${missing.join(', ')}`);
  const poetKeys = new Set(poems.flatMap((poem) => (poem.poet ? [poem.poet] : [])));
  const sourceKeys = new Set(poems.map((poem) => poem.source));
  return {
    sources: corpus.sources.filter((source) => sourceKeys.has(source.key)),
    poets: corpus.poets.filter((poet) => poetKeys.has(poet.key)),
    poems,
  };
}

function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) dupes.add(value);
    seen.add(value);
  }
  return [...dupes];
}

/**
 * Enforce the corpus policy. Returns a list of human-readable problems; an
 * empty list means the corpus may be imported.
 */
export function validateCorpus(corpus: CorpusFile, reference: ReferenceKeys): string[] {
  const problems: string[] = [];
  const sourceByKey = new Map(corpus.sources.map((s) => [s.key, s]));
  const poetKeys = new Set(corpus.poets.map((p) => p.key));

  for (const key of duplicates(corpus.sources.map((s) => s.key)))
    problems.push(`duplicate source key "${key}"`);
  for (const key of duplicates(corpus.poets.map((p) => p.key)))
    problems.push(`duplicate poet key "${key}"`);
  for (const slug of duplicates(corpus.poets.map((p) => p.slug)))
    problems.push(`duplicate poet slug "${slug}"`);
  for (const slug of duplicates(corpus.poems.map((p) => p.slug ?? p.key)))
    problems.push(`duplicate poem slug "${slug}"`);
  for (const key of duplicates(corpus.poems.map((p) => p.key)))
    problems.push(`duplicate poem key "${key}"`);

  for (const poet of corpus.poets) {
    if (poet.era && !reference.eras.has(poet.era)) {
      problems.push(`poet "${poet.key}": unknown era "${poet.era}"`);
    }
  }

  const verseKeys: string[] = [];
  for (const poem of corpus.poems) {
    const at = `poem "${poem.key}"`;
    const source = sourceByKey.get(poem.source);

    if (!source) problems.push(`${at}: unknown source "${poem.source}"`);
    if (poem.poet && !poetKeys.has(poem.poet)) problems.push(`${at}: unknown poet "${poem.poet}"`);
    if (!poem.poet && poem.attributionConfidence !== 'unknown') {
      problems.push(`${at}: a poem without a poet must have attributionConfidence "unknown"`);
    }
    if (poem.meter && !reference.meters.has(poem.meter)) {
      problems.push(`${at}: unknown meter "${poem.meter}"`);
    }

    // Rights policy.
    if (poem.publish && poem.rightsStatus === 'unknown') {
      problems.push(`${at}: cannot publish a poem whose rights status is "unknown"`);
    }
    if (poem.publish && poem.verification.status === 'rejected') {
      problems.push(`${at}: cannot publish a rejected poem`);
    }
    if (
      poem.textOrigin === 'source_transcription' &&
      source &&
      source.rightsStatus !== 'public_domain' &&
      source.kind !== 'license_agreement'
    ) {
      problems.push(
        `${at}: text may only be copied from a public-domain source or one covered by a licence agreement; ` +
          `use textOrigin "editorial_transcription" and treat "${source.key}" as a verification reference`,
      );
    }

    // Verification must be reproducible.
    if (
      poem.verification.status === 'verified' &&
      (!poem.verification.date || !poem.verification.note)
    ) {
      problems.push(`${at}: a verified poem needs a verification date and note`);
    }
    if (poem.verification.status === 'verified' && source && !source.url && !source.publisher) {
      problems.push(`${at}: a verified poem must cite a source with a URL or publisher`);
    }

    // Text shape.
    for (const [index, verse] of poem.verses.entries()) {
      if (poem.form === 'classical' && !verse.ajuz) {
        problems.push(`${at}, verse ${index + 1}: a classical verse needs both صدر and عجز`);
      }
      verseKeys.push(normalizeForSearch(`${verse.sadr} ${verse.ajuz ?? ''}`));
    }
  }

  for (const text of duplicates(verseKeys)) {
    problems.push(`the same verse appears more than once: "${text}"`);
  }

  return problems;
}

/** Derived search and matching columns for one verse. Canonical text is untouched. */
export function deriveVerseColumns(sadr: string, ajuz: string | undefined) {
  const whole = ajuz ? `${sadr} ${ajuz}` : sadr;
  const first = firstLetter(sadr);
  if (!first) throw new Error(`Verse has no Arabic letter: "${sadr}"`);
  return {
    sadrNorm: normalizeForSearch(sadr),
    ajuzNorm: ajuz ? normalizeForSearch(ajuz) : null,
    textNorm: normalizeForSearch(whole),
    phoneticKey: phoneticKey(whole),
    firstLetter: first.letter,
  };
}

export interface ExistingVerse {
  readonly id: string;
  readonly position: number;
  readonly textNorm: string;
}

export interface VerseIdentityPlan {
  /** For each incoming verse (by index): the existing verse id it keeps, or null for a new verse. */
  readonly keep: (string | null)[];
  /** Existing verses that are no longer in the poem. */
  readonly remove: string[];
}

/**
 * Keep verse ids stable across re-imports, so links, saved verses and posts that
 * point at a verse survive editorial changes. An incoming verse keeps the id of
 * an existing verse with the same normalised text; failing that, the id of the
 * verse at the same position (treated as a correction of that verse).
 */
export function planVerseIdentities(
  existing: readonly ExistingVerse[],
  incoming: readonly { textNorm: string }[],
): VerseIdentityPlan {
  const unused = new Map(existing.map((verse) => [verse.id, verse]));
  const keep: (string | null)[] = incoming.map(() => null);

  incoming.forEach((verse, index) => {
    for (const candidate of unused.values()) {
      if (candidate.textNorm === verse.textNorm) {
        keep[index] = candidate.id;
        unused.delete(candidate.id);
        return;
      }
    }
  });

  incoming.forEach((_verse, index) => {
    if (keep[index] !== null) return;
    for (const candidate of unused.values()) {
      if (candidate.position === index + 1) {
        keep[index] = candidate.id;
        unused.delete(candidate.id);
        return;
      }
    }
  });

  return { keep, remove: [...unused.keys()] };
}

/** Positions are moved out of the way by this offset while a poem is re-ordered. */
const POSITION_SHIFT = 10_000;

export interface ImportSummary {
  sources: number;
  poets: number;
  poems: number;
  verses: number;
}

/**
 * Upsert a validated corpus. Idempotent: re-running with the same file leaves
 * the database unchanged; editing a poem's verses replaces them.
 *
 * `ids` are the ids the site links to (seed/library-ids.json). Rows created here take them, so a
 * new database matches the shipped library; existing rows always keep the id they have.
 */
export async function importCorpus(
  db: Database,
  corpus: CorpusFile,
  ids?: LibraryIds,
): Promise<ImportSummary> {
  return db.transaction(async (tx) => {
    const sourceIds = new Map<string, string>();
    for (const s of corpus.sources) {
      const values = {
        importKey: s.key,
        kind: s.kind,
        title: s.title,
        authorOrEditor: s.authorOrEditor ?? null,
        publisher: s.publisher ?? null,
        publishedYear: s.publishedYear ?? null,
        edition: s.edition ?? null,
        url: s.url ?? null,
        revision: s.revision ?? null,
        accessedOn: s.accessedOn ?? null,
        license: s.license ?? null,
        rightsStatus: s.rightsStatus,
        notes: s.notes ?? null,
      };
      const [row] = await tx
        .insert(sources)
        .values(values)
        .onConflictDoUpdate({ target: sources.importKey, set: values })
        .returning({ id: sources.id });
      sourceIds.set(s.key, row!.id);
    }

    const poetIds = new Map<string, string>();
    for (const p of corpus.poets) {
      const values = {
        importKey: p.key,
        slug: p.slug,
        nameAr: p.nameAr,
        fullNameAr: p.fullNameAr ?? null,
        nameNorm: normalizeForSearch(`${p.nameAr} ${p.fullNameAr ?? ''}`),
        eraSlug: p.era ?? null,
        birthYearCe: p.birthYearCe ?? null,
        deathYearCe: p.deathYearCe ?? null,
        birthYearAh: p.birthYearAh ?? null,
        deathYearAh: p.deathYearAh ?? null,
      };
      const [row] = await tx
        .insert(poets)
        .values({ ...values, id: ids?.poets[p.key] })
        .onConflictDoUpdate({ target: poets.importKey, set: values })
        .returning({ id: poets.id });
      poetIds.set(p.key, row!.id);
    }

    let verseCount = 0;
    for (const poem of corpus.poems) {
      // Stored as written (a hamza rawi stays ء); duel rules apply letter classes when comparing.
      const rhymeLetter = poem.rhymeLetter ?? null;
      const values = {
        importKey: poem.key,
        slug: poem.slug ?? poem.key,
        poetId: poem.poet ? poetIds.get(poem.poet)! : null,
        titleAr: poem.titleAr ?? null,
        titleNorm: poem.titleAr ? normalizeForSearch(poem.titleAr) : null,
        form: poem.form,
        meterSlug: poem.meter ?? null,
        rhymeLetter,
        completeness: poem.completeness,
        sourceId: sourceIds.get(poem.source)!,
        sourceLocator: poem.sourceLocator ?? null,
        textOrigin: poem.textOrigin,
        rightsStatus: poem.rightsStatus,
        rightsNote: poem.rightsNote ?? null,
        attributionConfidence: poem.attributionConfidence,
        verificationStatus: poem.verification.status,
        verifiedAt:
          poem.verification.status === 'verified' && poem.verification.date
            ? new Date(`${poem.verification.date}T00:00:00Z`)
            : null,
        verificationNote: poem.verification.note ?? null,
        editorialNote: poem.editorialNote ?? null,
        isPublished: poem.publish,
      };
      const [row] = await tx
        .insert(poems)
        .values({ ...values, id: ids?.poems[poem.key]?.id })
        .onConflictDoUpdate({ target: poems.importKey, set: values })
        .returning({ id: poems.id });
      const poemId = row!.id;

      const incoming = poem.verses.map((verse, index) => ({
        poemId,
        position: index + 1,
        sourceLine: verse.sourceLine ?? null,
        sadr: verse.sadr,
        ajuz: verse.ajuz ?? null,
        rhymeLetter: poem.form === 'classical' ? rhymeLetter : null,
        ...deriveVerseColumns(verse.sadr, verse.ajuz),
      }));
      const existing = await tx
        .select({ id: verses.id, position: verses.position, textNorm: verses.textNorm })
        .from(verses)
        .where(eq(verses.poemId, poemId));
      const plan = planVerseIdentities(existing, incoming);
      const taken = new Set(existing.map((verse) => verse.id));
      const shippedIds = ids?.poems[poem.key]?.verses.split(' ') ?? [];

      if (plan.remove.length > 0) {
        await tx.delete(verses).where(inArray(verses.id, plan.remove));
      }
      // Free every position before re-numbering (positions are unique per poem).
      await tx
        .update(verses)
        .set({ position: sql`${verses.position} + ${POSITION_SHIFT}` })
        .where(eq(verses.poemId, poemId));
      for (const [index, values] of incoming.entries()) {
        const keptId = plan.keep[index];
        if (keptId) {
          await tx.update(verses).set(values).where(eq(verses.id, keptId));
        } else {
          const id = shippedIds[index];
          await tx.insert(verses).values(id && !taken.has(id) ? { ...values, id } : values);
        }
      }
      verseCount += poem.verses.length;
    }

    return {
      sources: corpus.sources.length,
      poets: corpus.poets.length,
      poems: corpus.poems.length,
      verses: verseCount,
    };
  });
}
