import {
  containsArabic,
  finalLetter,
  firstLetter,
  normalizeForSearch,
  phoneticKey,
  rhymeLetterClass,
  sameLetter,
  splitVerse,
} from '@workspace/arabic';
import type { RecitedVerse, TextSource } from '@workspace/duel-engine';
import { matchVerse, type MatchCandidate } from '@workspace/matching';
import { withBase } from '@/lib/paths';

/*
 * The whole library in the browser: one static file, stored by the service
 * worker, so everything that needs verses (daily challenge, duels, posts,
 * saved items) works offline and without a server.
 */

export interface LibraryVerse {
  /** Stable id: poem slug and position, e.g. `imru-al-qays-muallaqa#12`. */
  id: string;
  poemIndex: number;
  position: number;
  sadr: string;
  ajuz: string | null;
  firstLetter: string;
  lastLetter: string;
  sadrNorm: string;
  textNorm: string;
}

export interface LibraryPoem {
  slug: string;
  title: string;
  poetIndex: number;
  meter: string;
  rhyme: string;
  verified: boolean;
}

export interface LibraryPoet {
  slug: string;
  name: string;
  era: string;
}

export interface ClientLibrary {
  poets: LibraryPoet[];
  poems: LibraryPoem[];
  verses: LibraryVerse[];
  byId: Map<string, LibraryVerse>;
  poemBySlug: Map<string, LibraryPoem>;
  /** Verified verses that have both hemistichs (what games draw from). */
  playable: LibraryVerse[];
  /** How many playable verses start with each letter. */
  openings: Map<string, number>;
}

interface RawLibrary {
  poets: [string, string, string][];
  poems: [string, string, number, string, string, number][];
  verses: [number, number, string, string, string, string][];
}

export function verseId(poemSlug: string, position: number): string {
  return `${poemSlug}#${position}`;
}

let loading: Promise<ClientLibrary> | null = null;

export function loadLibrary(): Promise<ClientLibrary> {
  loading ??= fetch(withBase('/library-data.json'))
    .then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json() as Promise<RawLibrary>;
    })
    .then(build)
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

function build(raw: RawLibrary): ClientLibrary {
  const poets = raw.poets.map(([slug, name, era]) => ({ slug, name, era }));
  const poems = raw.poems.map(([slug, title, poetIndex, meter, rhyme, verified]) => ({
    slug,
    title,
    poetIndex,
    meter,
    rhyme,
    verified: verified === 1,
  }));
  const verses = raw.verses.map(([poemIndex, position, sadr, ajuz, first, last]) => {
    const sadrNorm = normalizeForSearch(sadr);
    return {
      id: verseId(poems[poemIndex]!.slug, position),
      poemIndex,
      position,
      sadr,
      ajuz: ajuz || null,
      firstLetter: first,
      lastLetter: last,
      sadrNorm,
      textNorm: ajuz ? `${sadrNorm} ${normalizeForSearch(ajuz)}` : sadrNorm,
    } satisfies LibraryVerse;
  });
  const playable = verses.filter((verse) => verse.ajuz && poems[verse.poemIndex]!.verified);
  const openings = new Map<string, number>();
  for (const verse of playable) {
    openings.set(verse.firstLetter, (openings.get(verse.firstLetter) ?? 0) + 1);
  }
  return {
    poets,
    poems,
    verses,
    byId: new Map(verses.map((verse) => [verse.id, verse])),
    poemBySlug: new Map(poems.map((poem) => [poem.slug, poem])),
    playable,
    openings,
  };
}

export function poetOf(library: ClientLibrary, verse: LibraryVerse): LibraryPoet | null {
  const index = library.poems[verse.poemIndex]!.poetIndex;
  return index >= 0 ? library.poets[index]! : null;
}

export function poemOf(library: ClientLibrary, verse: LibraryVerse): LibraryPoem {
  return library.poems[verse.poemIndex]!;
}

/* ---- Identification: is what someone typed a verse we hold? ---- */

export interface Identified {
  decision: 'verified' | 'likely' | 'none';
  verse: LibraryVerse | null;
  score: number;
}

const candidateCache = new WeakMap<LibraryVerse, MatchCandidate>();

function asCandidate(library: ClientLibrary, verse: LibraryVerse): MatchCandidate {
  let candidate = candidateCache.get(verse);
  if (!candidate) {
    candidate = {
      id: verse.id,
      sadrNorm: verse.sadrNorm,
      ajuzNorm: verse.ajuz ? normalizeForSearch(verse.ajuz) : null,
      textNorm: verse.textNorm,
      phoneticKey: phoneticKey(verse.textNorm),
      verified: library.poems[verse.poemIndex]!.verified,
    };
    candidateCache.set(verse, candidate);
  }
  return candidate;
}

/**
 * Find the library verse a text is. Candidates are narrowed to verses that
 * share a word with the input (a browser cannot score 3,000+ verses against
 * every keystroke), then the same matcher as the full app decides.
 */
export function identify(library: ClientLibrary, text: string): Identified {
  const { sadr, ajuz } = splitVerse(text);
  const whole = normalizeForSearch(ajuz ? `${sadr} ${ajuz}` : sadr);
  if (whole.length < 4) return { decision: 'none', verse: null, score: 0 };
  const words = whole.split(' ').filter((word) => word.length >= 3);
  if (words.length === 0) return { decision: 'none', verse: null, score: 0 };
  const pool = library.verses.filter((verse) =>
    words.some((word) => verse.textNorm.includes(word)),
  );
  const result = matchVerse(
    { sadr, ajuz },
    pool.slice(0, 600).map((verse) => asCandidate(library, verse)),
  );
  const best = result.best ? library.byId.get(result.best.candidate.id)! : null;
  return { decision: result.decision, verse: best, score: result.best?.score ?? 0 };
}

/** What the duel engine judges, made from a typed (or corrected) verse. */
export function reciteText(
  library: ClientLibrary,
  text: string,
  source: TextSource = 'typed',
): RecitedVerse {
  const trimmed = text.trim();
  const { sadr, ajuz } = splitVerse(trimmed);
  if (!trimmed || !containsArabic(trimmed)) {
    return {
      sadr: trimmed,
      ajuz: null,
      verseId: null,
      recognition: 'failed',
      score: 0,
      firstLetter: null,
      lastLetter: null,
      keys: [],
      audioAssetId: null,
      source,
    };
  }
  const found = identify(library, trimmed);
  const best = found.decision === 'none' ? null : found.verse;
  const keys = new Set<string>([`text:${normalizeForSearch(sadr)}`]);
  if (found.decision === 'verified' && best) {
    keys.add(`verse:${best.id}`);
    keys.add(`text:${best.sadrNorm}`);
  }
  return {
    sadr,
    ajuz,
    verseId: best?.id ?? null,
    recognition: found.decision,
    score: found.score,
    firstLetter:
      found.decision === 'verified' && best
        ? best.firstLetter
        : (firstLetter(sadr)?.letter ?? null),
    lastLetter: best ? best.lastLetter : finalLetter(ajuz ?? sadr),
    keys: [...keys],
    audioAssetId: null,
    source,
  };
}

/** A library verse as the practice opponent recites it. */
export function botRecitation(verse: LibraryVerse): RecitedVerse {
  return {
    sadr: verse.sadr,
    ajuz: verse.ajuz,
    verseId: verse.id,
    recognition: 'verified',
    score: 1,
    firstLetter: verse.firstLetter,
    lastLetter: verse.lastLetter,
    keys: [`verse:${verse.id}`, `text:${verse.sadrNorm}`],
    audioAssetId: null,
    source: 'library',
  };
}

export { rhymeLetterClass, sameLetter };
