import 'server-only';
import { normalizeForSearch, phoneticKey } from '@workspace/arabic';
import { schema } from '@workspace/db';
import { matchVerse, type MatchResult, type VerseInput } from '@workspace/matching';
import { and, desc, eq, ne, or, sql } from 'drizzle-orm';
import { getDb } from './db';

const { verses, poems, poets } = schema;

export interface SuggestedVerse {
  verseId: string;
  sadr: string;
  ajuz: string | null;
  poetName: string | null;
  poemTitle: string | null;
  poemSlug: string;
  score: number;
}

export interface AttributionSuggestion {
  decision: MatchResult['decision'];
  best: SuggestedVerse | null;
  alternatives: SuggestedVerse[];
}

/**
 * Find corpus verses that the given text may be, and how sure we are.
 * Retrieval casts a wide net (trigram similarity on text and on the phonetic
 * key); the matcher then decides conservatively.
 */
export async function suggestAttribution(input: VerseInput): Promise<AttributionSuggestion> {
  const whole = normalizeForSearch(input.ajuz ? `${input.sadr} ${input.ajuz}` : input.sadr);
  if (whole.length < 4) return { decision: 'none', best: null, alternatives: [] };
  const key = phoneticKey(whole);

  const rows = await getDb()
    .select({
      id: verses.id,
      sadr: verses.sadr,
      ajuz: verses.ajuz,
      sadrNorm: verses.sadrNorm,
      ajuzNorm: verses.ajuzNorm,
      textNorm: verses.textNorm,
      phoneticKey: verses.phoneticKey,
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
    .limit(12);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const result = matchVerse(
    input,
    rows.map((row) => ({
      id: row.id,
      sadrNorm: row.sadrNorm,
      ajuzNorm: row.ajuzNorm,
      textNorm: row.textNorm,
      phoneticKey: row.phoneticKey,
      verified: row.verificationStatus === 'verified',
    })),
  );

  const toSuggested = (entry: MatchResult['alternatives'][number]): SuggestedVerse => {
    const row = byId.get(entry.candidate.id)!;
    return {
      verseId: row.id,
      sadr: row.sadr,
      ajuz: row.ajuz,
      poetName: row.poetName,
      poemTitle: row.poemTitle,
      poemSlug: row.poemSlug,
      score: Math.round(entry.score * 1000) / 1000,
    };
  };

  return {
    decision: result.decision,
    best: result.best ? toSuggested(result.best) : null,
    alternatives: result.alternatives.map(toSuggested),
  };
}
