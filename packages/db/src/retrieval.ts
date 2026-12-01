import { and, desc, eq, ne, or, sql } from 'drizzle-orm';
import type { Database } from './client';
import { poems, poets, verses } from './schema';

export interface VerseCandidateRow {
  id: string;
  sadr: string;
  ajuz: string | null;
  sadrNorm: string;
  ajuzNorm: string | null;
  textNorm: string;
  phoneticKey: string;
  firstLetter: string;
  rhymeLetter: string | null;
  verified: boolean;
  poetName: string | null;
  poemTitle: string | null;
  poemSlug: string;
}

/**
 * Corpus verses a text may be. Retrieval casts a wide net (trigram similarity
 * on the normalised text and on the phonetic key); `@workspace/matching` then
 * decides conservatively. Shared by the app and the evaluation harness so
 * both measure the same pipeline.
 *
 * @param whole the text, already passed through `normalizeForSearch`
 * @param key its `phoneticKey`
 */
export async function retrieveVerseCandidates(
  db: Database,
  whole: string,
  key: string,
  limit = 12,
): Promise<VerseCandidateRow[]> {
  const rows = await db
    .select({
      id: verses.id,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      sadrNorm: verses.sadrNorm,
      ajuzNorm: verses.ajuzNorm,
      textNorm: verses.textNorm,
      phoneticKey: verses.phoneticKey,
      firstLetter: verses.firstLetter,
      rhymeLetter: verses.rhymeLetter,
      verificationStatus: poems.verificationStatus,
      poetName: poets.nameAr,
      poemTitle: poems.titleAr,
      poemSlug: poems.slug,
    })
    .from(verses)
    .innerJoin(poems, eq(poems.id, verses.poemId))
    .leftJoin(poets, eq(poets.id, poems.poetId))
    .where(
      and(
        eq(poems.isPublished, true),
        ne(poems.verificationStatus, 'rejected'),
        or(
          sql`${verses.textNorm} % ${whole}`,
          sql`${whole} <% ${verses.textNorm}`,
          sql`${verses.phoneticKey} % ${key}`,
          sql`${key} <% ${verses.phoneticKey}`,
        ),
      ),
    )
    .orderBy(
      desc(
        sql`greatest(word_similarity(${whole}, ${verses.textNorm}), similarity(${verses.textNorm}, ${whole}), word_similarity(${key}, ${verses.phoneticKey}))`,
      ),
    )
    .limit(limit);

  return rows.map(({ verificationStatus, ...row }) => ({
    ...row,
    verified: verificationStatus === 'verified',
  }));
}
