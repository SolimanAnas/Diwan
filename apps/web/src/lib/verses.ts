import 'server-only';
import { schema } from '@workspace/db';
import { and, eq, ne, sql } from 'drizzle-orm';
import { getDb } from './db';

const { verses, poems, poets, sources, meters, eras } = schema;

/** Everything needed to show a verse together with its provenance. */
export interface VerseWithProvenance {
  id: string;
  sadr: string;
  ajuz: string | null;
  rhymeLetter: string | null;
  poet: {
    nameAr: string;
    fullNameAr: string | null;
    eraNameAr: string | null;
    deathYearAh: number | null;
    deathYearCe: number | null;
  } | null;
  poem: {
    titleAr: string | null;
    meterNameAr: string | null;
    attributionConfidence: 'established' | 'attributed' | 'disputed' | 'unknown';
    verificationStatus: 'unreviewed' | 'verified' | 'needs_correction' | 'rejected';
    verifiedAt: string | null;
    rightsStatus: 'public_domain' | 'licensed' | 'user_original' | 'unknown' | 'takedown';
    textOrigin: 'source_transcription' | 'editorial_transcription';
    editorialNote: string | null;
  };
  source: {
    title: string;
    url: string | null;
    revision: string | null;
    license: string | null;
  };
}

/**
 * A random verified, published verse — optionally different from `excludeId`.
 * `ORDER BY random()` is fine for the curated seed; replace with a sampled
 * strategy once the corpus is large.
 */
export async function getRandomVerifiedVerse(
  excludeId?: string,
): Promise<VerseWithProvenance | null> {
  const conditions = [eq(poems.isPublished, true), eq(poems.verificationStatus, 'verified')];
  if (excludeId) conditions.push(ne(verses.id, excludeId));

  const [row] = await getDb()
    .select({
      id: verses.id,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      rhymeLetter: verses.rhymeLetter,
      poetNameAr: poets.nameAr,
      poetFullNameAr: poets.fullNameAr,
      poetDeathYearAh: poets.deathYearAh,
      poetDeathYearCe: poets.deathYearCe,
      eraNameAr: eras.nameAr,
      titleAr: poems.titleAr,
      meterNameAr: meters.nameAr,
      attributionConfidence: poems.attributionConfidence,
      verificationStatus: poems.verificationStatus,
      verifiedAt: poems.verifiedAt,
      rightsStatus: poems.rightsStatus,
      textOrigin: poems.textOrigin,
      editorialNote: poems.editorialNote,
      sourceTitle: sources.title,
      sourceUrl: sources.url,
      sourceRevision: sources.revision,
      sourceLicense: sources.license,
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .innerJoin(sources, eq(sources.id, poems.sourceId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .leftJoin(eras, eq(eras.slug, poets.eraSlug))
    .leftJoin(meters, eq(meters.slug, poems.meterSlug))
    .where(and(...conditions))
    .orderBy(sql`random()`)
    .limit(1);

  if (!row) return null;

  return {
    id: row.id,
    sadr: row.sadr,
    ajuz: row.ajuz,
    rhymeLetter: row.rhymeLetter,
    poet: row.poetNameAr
      ? {
          nameAr: row.poetNameAr,
          fullNameAr: row.poetFullNameAr,
          eraNameAr: row.eraNameAr,
          deathYearAh: row.poetDeathYearAh,
          deathYearCe: row.poetDeathYearCe,
        }
      : null,
    poem: {
      titleAr: row.titleAr,
      meterNameAr: row.meterNameAr,
      attributionConfidence: row.attributionConfidence,
      verificationStatus: row.verificationStatus,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      rightsStatus: row.rightsStatus,
      textOrigin: row.textOrigin,
      editorialNote: row.editorialNote,
    },
    source: {
      title: row.sourceTitle,
      url: row.sourceUrl,
      revision: row.sourceRevision,
      license: row.sourceLicense,
    },
  };
}
