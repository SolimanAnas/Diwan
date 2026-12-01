import { normalizeForSearch, phoneticKey } from '@workspace/arabic';
import { alignmentScore } from './similarity';

/*
 * Verse matching: given text someone typed (or, later, speech recognition
 * produced), how sure are we that it is a particular corpus verse?
 *
 * The answer is deliberately conservative. A verse is only "verified" when the
 * match is strong, unambiguous, and the corpus record itself is verified.
 * Anything less is "likely" (shown to the person for confirmation) or "none".
 * Nothing here ever invents an attribution.
 */

export interface VerseInput {
  readonly sadr: string;
  /** Null when only one hemistich (or one line) was given. */
  readonly ajuz: string | null;
}

export interface MatchCandidate {
  readonly id: string;
  readonly sadrNorm: string;
  readonly ajuzNorm: string | null;
  readonly textNorm: string;
  readonly phoneticKey: string;
  /** Whether the corpus record (its poem) is editorially verified. */
  readonly verified: boolean;
}

export interface ScoredCandidate {
  readonly candidate: MatchCandidate;
  /** Final confidence in [0, 1]. */
  readonly score: number;
  readonly textScore: number;
  readonly phoneticScore: number;
  /** Which part of the candidate the input was compared with. */
  readonly coverage: 'verse' | 'sadr' | 'ajuz';
}

export type MatchDecision = 'verified' | 'likely' | 'none';

export interface MatchResult {
  readonly decision: MatchDecision;
  /** The best candidate when the decision is verified or likely. */
  readonly best: ScoredCandidate | null;
  /** Candidates worth showing a person (best first), all above the likely threshold. */
  readonly alternatives: readonly ScoredCandidate[];
}

/** Version tag stored with recognition results, so old decisions can be re-examined. */
export const MATCHER_VERSION = 'text-align-1';

/** At or above: strong enough to verify (if also unambiguous and the record is verified). */
export const VERIFIED_THRESHOLD = 0.9;
/** At or above: worth suggesting to a person. */
export const LIKELY_THRESHOLD = 0.7;
/** The best must beat the runner-up by this much to count as unambiguous… */
const AMBIGUITY_MARGIN = 0.04;
/** …unless it is a near-exact match. */
const NEAR_EXACT = 0.985;
/** Matching only one hemistich is slightly less certain than the whole verse. */
const PARTIAL_PENALTY = 0.97;
/** Phonetic agreement counts for a little less than textual agreement. */
const PHONETIC_WEIGHT = 0.95;

function words(text: string): string[] {
  return text === '' ? [] : text.split(' ');
}

function compare(inputNorm: string, targetNorm: string) {
  const textScore = alignmentScore(words(inputNorm), words(targetNorm));
  const phoneticScore = alignmentScore(
    words(phoneticKey(inputNorm)),
    words(phoneticKey(targetNorm)),
  );
  return { textScore, phoneticScore, score: Math.max(textScore, phoneticScore * PHONETIC_WEIGHT) };
}

/** Score one candidate. Inputs are normalised here; candidates come pre-normalised. */
export function scoreCandidate(input: VerseInput, candidate: MatchCandidate): ScoredCandidate {
  const sadr = normalizeForSearch(input.sadr);
  const ajuz = input.ajuz ? normalizeForSearch(input.ajuz) : '';

  if (ajuz !== '') {
    const whole = compare(`${sadr} ${ajuz}`, candidate.textNorm);
    return { candidate, coverage: 'verse', ...whole };
  }

  // One line given: it may be the whole verse on one line, or a single hemistich.
  const options: ScoredCandidate[] = [
    { candidate, coverage: 'verse', ...compare(sadr, candidate.textNorm) },
    { candidate, coverage: 'sadr', ...penalise(compare(sadr, candidate.sadrNorm)) },
  ];
  if (candidate.ajuzNorm) {
    options.push({ candidate, coverage: 'ajuz', ...penalise(compare(sadr, candidate.ajuzNorm)) });
  }
  return options.reduce((best, option) => (option.score > best.score ? option : best));
}

function penalise(scores: { textScore: number; phoneticScore: number; score: number }) {
  return { ...scores, score: scores.score * PARTIAL_PENALTY };
}

/** Score and rank candidates, best first. */
export function rankCandidates(
  input: VerseInput,
  candidates: readonly MatchCandidate[],
): ScoredCandidate[] {
  return candidates
    .map((candidate) => scoreCandidate(input, candidate))
    .sort((a, b) => b.score - a.score);
}

/** Decide what the ranked candidates support. */
export function decide(ranked: readonly ScoredCandidate[]): MatchResult {
  const alternatives = ranked.filter((entry) => entry.score >= LIKELY_THRESHOLD).slice(0, 3);
  const [best, runnerUp] = alternatives;
  if (!best) return { decision: 'none', best: null, alternatives: [] };

  const unambiguous =
    !runnerUp || best.score >= NEAR_EXACT || best.score - runnerUp.score >= AMBIGUITY_MARGIN;
  const strong = best.score >= VERIFIED_THRESHOLD;

  if (strong && unambiguous && best.candidate.verified) {
    return { decision: 'verified', best, alternatives };
  }
  return { decision: 'likely', best, alternatives };
}

/** Convenience: rank and decide in one call. */
export function matchVerse(input: VerseInput, candidates: readonly MatchCandidate[]): MatchResult {
  return decide(rankCandidates(input, candidates));
}
