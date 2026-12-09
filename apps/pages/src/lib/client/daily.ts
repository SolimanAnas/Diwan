import { getPoetProfile, POET_PROFILES } from '@workspace/db/poet-profiles';
import { poetOfTheDaySlug, type PoetProfile } from '@workspace/db/poet-profile';
import { deterministicIndex, shuffleDeterministic } from './daily-rules';
import {
  poemOf,
  poetOf,
  type ClientLibrary,
  type LibraryPoem,
  type LibraryPoet,
  type LibraryVerse,
} from './library';

export interface Puzzle {
  verse: LibraryVerse;
  /** Four hemistichs; one is the verse's own. */
  options: { id: string; ajuz: string }[];
  dayKey: string | null;
}

/** The verse of the day: the same verse for everyone on a given (UTC) day. */
export function dailyVerse(
  library: ClientLibrary,
  dayKey: string,
  /** Steps past today's verse (the refresh button); 0 is the verse everyone sees. */
  shift = 0,
): LibraryVerse | null {
  const pool = library.playable;
  if (pool.length === 0) return null;
  return pool[(deterministicIndex(`daily-verse:${dayKey}`, pool.length) + shift) % pool.length]!;
}

/** «أكمل البيت»: today's puzzle when `dayKey` is given, otherwise a random practice one. */
export function completeVersePuzzle(
  library: ClientLibrary,
  dayKey: string | null,
  excludeId?: string,
): Puzzle | null {
  const pool = library.playable.filter((verse) => verse.id !== excludeId);
  if (pool.length < 4) return null;
  const verse = dayKey
    ? pool[deterministicIndex(`complete-verse:${dayKey}`, pool.length)]!
    : pool[Math.floor(Math.random() * pool.length)]!;
  const rhyme = library.poems[verse.poemIndex]!.rhyme;
  // Prefer wrong answers on the same rhyme, so the choice is about the verse.
  const others = pool.filter((other) => other.id !== verse.id && other.ajuz !== verse.ajuz);
  const same = others.filter((other) => rhyme && library.poems[other.poemIndex]!.rhyme === rhyme);
  const ordered = dayKey
    ? shuffleDeterministic(
        [...same, ...others.filter((o) => !same.includes(o))],
        `distractors:${dayKey}`,
      )
    : [...same, ...others].sort(() => Math.random() - 0.5);
  const picks: LibraryVerse[] = [];
  const seen = new Set([verse.ajuz]);
  const bySame = dayKey ? shuffleDeterministic(same, `same:${dayKey}`) : same;
  for (const other of [...bySame, ...ordered]) {
    if (!other.ajuz || seen.has(other.ajuz)) continue;
    seen.add(other.ajuz);
    picks.push(other);
    if (picks.length === 3) break;
  }
  const options = [verse, ...picks].map((item) => ({ id: item.id, ajuz: item.ajuz! }));
  return {
    verse,
    dayKey,
    options: dayKey
      ? shuffleDeterministic(options, `options:${dayKey}`)
      : options.sort(() => Math.random() - 0.5),
  };
}

export function verseHints(library: ClientLibrary, verse: LibraryVerse): string[] {
  const poem = poemOf(library, verse);
  return [poem.meter ? `بحر ${poem.meter}` : '', poem.rhyme ? `قافية ${poem.rhyme}` : ''].filter(
    Boolean,
  );
}

export { poemOf, poetOf };

export interface PoetOfTheDay {
  poet: LibraryPoet;
  profile: PoetProfile;
  /** One of the poet's poems in the library, with its opening verse. */
  poem: LibraryPoem | null;
  verse: LibraryVerse | null;
}

/**
 * The poet of the day: the same poet for everyone on a given (UTC) day, drawn from the
 * library's poets that have a biography, best-known first. `shift` steps further along.
 */
export function poetOfTheDay(
  library: ClientLibrary,
  dayKey: string,
  shift = 0,
): PoetOfTheDay | null {
  const inLibrary = new Set(library.poets.map((poet) => poet.slug));
  const slug = poetOfTheDaySlug(
    dayKey,
    POET_PROFILES.filter((profile) => inLibrary.has(profile.slug)).map((profile) => profile.slug),
    shift,
  );
  if (!slug) return null;
  const profile = getPoetProfile(slug);
  const poetIndex = library.poets.findIndex((poet) => poet.slug === slug);
  if (!profile || poetIndex < 0) return null;
  const poems = library.poems.filter((poem) => poem.poetIndex === poetIndex);
  const poem = poems.find((candidate) => candidate.verified) ?? poems[0] ?? null;
  const verse = poem
    ? (library.verses.find((v) => library.poems[v.poemIndex] === poem && v.ajuz) ?? null)
    : null;
  return { poet: library.poets[poetIndex]!, profile, poem, verse };
}
