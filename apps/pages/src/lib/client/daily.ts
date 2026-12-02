import { deterministicIndex, shuffleDeterministic } from './daily-rules';
import { poemOf, poetOf, type ClientLibrary, type LibraryVerse } from './library';

export interface Puzzle {
  verse: LibraryVerse;
  /** Four hemistichs; one is the verse's own. */
  options: { id: string; ajuz: string }[];
  dayKey: string | null;
}

/** The verse of the day: the same verse for everyone on a given (UTC) day. */
export function dailyVerse(library: ClientLibrary, dayKey: string): LibraryVerse | null {
  const pool = library.playable;
  if (pool.length === 0) return null;
  return pool[deterministicIndex(`daily-verse:${dayKey}`, pool.length)]!;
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
