import 'server-only';
import { normalizeForSearch, phoneticKey } from '@workspace/arabic';
import { retrieveVerseCandidates } from '@workspace/db/retrieval';
import { matchVerse, type MatchResult, type VerseInput } from '@workspace/matching';
import { getDb } from './db';

export interface SuggestedVerse {
  verseId: string;
  sadr: string;
  ajuz: string | null;
  poetName: string | null;
  poemTitle: string | null;
  poemSlug: string;
  /** First letter's comparison class. */
  firstLetter: string;
  /** Rhyme letter (رويّ) as recorded in the corpus, if any. */
  rhymeLetter: string | null;
  score: number;
  verified: boolean;
}

export interface AttributionSuggestion {
  decision: MatchResult['decision'];
  best: SuggestedVerse | null;
  alternatives: SuggestedVerse[];
}

/**
 * Find corpus verses that the given text may be, and how sure we are.
 * Retrieval casts a wide net (see `retrieveVerseCandidates`); the matcher
 * then decides conservatively.
 */
export async function suggestAttribution(input: VerseInput): Promise<AttributionSuggestion> {
  const whole = normalizeForSearch(input.ajuz ? `${input.sadr} ${input.ajuz}` : input.sadr);
  if (whole.length < 4) return { decision: 'none', best: null, alternatives: [] };

  const rows = await retrieveVerseCandidates(getDb(), whole, phoneticKey(whole));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const result = matchVerse(input, rows);

  const toSuggested = (entry: MatchResult['alternatives'][number]): SuggestedVerse => {
    const row = byId.get(entry.candidate.id)!;
    return {
      verseId: row.id,
      sadr: row.sadr,
      ajuz: row.ajuz,
      poetName: row.poetName,
      poemTitle: row.poemTitle,
      poemSlug: row.poemSlug,
      firstLetter: row.firstLetter,
      rhymeLetter: row.rhymeLetter,
      score: Math.round(entry.score * 1000) / 1000,
      verified: row.verified,
    };
  };

  return {
    decision: result.decision,
    best: result.best ? toSuggested(result.best) : null,
    alternatives: result.alternatives.map(toSuggested),
  };
}
