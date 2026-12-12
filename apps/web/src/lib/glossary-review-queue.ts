import { glossKey, verseGlossSegments, type VerseGloss } from './verse-gloss-segments';
import { getVerseGlosses } from './verse-glossary';

export interface QueuePoem {
  slug: string;
  titleAr: string;
  verses: { sadr: string; ajuz: string | null }[];
}

interface QueueOptions {
  limit: number;
  skipCommon: number;
  minPoems: number;
  terms?: readonly string[];
}

const tokenPattern = /[\p{L}\p{M}]+/gu;
const plain = (text: string) => glossKey(text).trim().replace(/\s+/gu, ' ');
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function buildGlossaryReviewQueue(poems: readonly QueuePoem[], options: QueueOptions) {
  const approved = new Map<string, VerseGloss[]>();
  for (const poem of poems) {
    for (const { sadr, ajuz } of poem.verses) {
      for (const note of getVerseGlosses(poem.slug, sadr, ajuz) ?? []) {
        const key = plain(note.surface);
        const notes = approved.get(key) ?? [];
        if (
          !notes.some(
            ({ meaning, source }) => meaning === note.meaning && source.href === note.source.href,
          )
        ) {
          notes.push(note);
        }
        approved.set(key, notes);
      }
    }
  }

  // Known and explicitly requested expressions are matched literally; no roots or guessed senses.
  const explicit = new Set((options.terms ?? []).map(plain).filter(Boolean));
  const phraseIndex = new Map<string, string[][]>();
  for (const term of new Set([...approved.keys(), ...explicit])) {
    const words = term.split(' ');
    if (words.length < 2) continue;
    const first = words[0]!;
    const candidates = phraseIndex.get(first) ?? [];
    candidates.push(words);
    phraseIndex.set(first, candidates);
  }

  interface Context {
    slug: string;
    titleAr: string;
    position: number;
    half: VerseGloss['half'];
    surface: string;
    sadr: string;
    ajuz: string | null;
  }

  const frequency = new Map<string, number>();
  const groups = new Map<string, { count: number; poems: Set<string>; examples: Context[] }>();
  let fullVerses = 0;
  for (const poem of poems) {
    for (const [i, { sadr, ajuz }] of poem.verses.entries()) {
      if (!ajuz) continue;
      fullVerses += 1;
      const notes = getVerseGlosses(poem.slug, sadr, ajuz) ?? [];
      for (const [half, text] of [
        ['sadr', sadr],
        ['ajuz', ajuz],
      ] as const) {
        const occurrences = new Map<string, string>();
        const words = [...text.matchAll(tokenPattern)];
        const keys = words.map((word) => plain(word[0]));
        for (const [index, word] of words.entries()) {
          const key = keys[index]!;
          if (!/\p{Script=Arabic}/u.test(key)) continue;
          if (key.length >= 4 || approved.has(key) || explicit.has(key)) {
            occurrences.set(key, word[0]);
          }
          for (const phrase of phraseIndex.get(key) ?? []) {
            if (
              !phrase.every((part, offset) => {
                const current = words[index + offset];
                const previous = words[index + offset - 1];
                return (
                  current &&
                  keys[index + offset] === part &&
                  (offset === 0 ||
                    (previous &&
                      /^\s+$/u.test(
                        text.slice(previous.index + previous[0].length, current.index),
                      )))
                );
              })
            )
              continue;
            const last = words[index + phrase.length - 1]!;
            occurrences.set(phrase.join(' '), text.slice(word.index, last.index + last[0].length));
          }
        }
        // Don't queue the same expression where it is already annotated in that half.
        const covered = new Set(
          verseGlossSegments(text, notes, half).flatMap(({ gloss }) =>
            gloss ? [plain(gloss.surface)] : [],
          ),
        );
        for (const [term, surface] of occurrences) {
          frequency.set(term, (frequency.get(term) ?? 0) + 1);
          if (covered.has(term) || (explicit.size && !explicit.has(term))) continue;
          const group = groups.get(term) ?? { count: 0, poems: new Set(), examples: [] };
          group.count += 1;
          if (group.examples.length < 4 && !group.poems.has(poem.slug)) {
            group.examples.push({
              slug: poem.slug,
              titleAr: poem.titleAr,
              position: i + 1,
              half,
              surface,
              sadr,
              ajuz,
            });
          }
          group.poems.add(poem.slug);
          groups.set(term, group);
        }
      }
    }
  }

  const stop = new Set(
    [...frequency]
      .filter(([term]) => !term.includes(' '))
      .sort((a, b) => b[1] - a[1] || compare(a[0], b[0]))
      .slice(0, options.skipCommon)
      .map(([term]) => term),
  );
  const qualified = [...groups].filter(
    ([term, g]) =>
      explicit.size > 0 ||
      (g.poems.size >= options.minPoems && (!stop.has(term) || approved.has(term))),
  );
  qualified.sort(
    ([a, ga], [b, gb]) =>
      Number(approved.has(b)) - Number(approved.has(a)) ||
      gb.poems.size - ga.poems.size ||
      gb.count - ga.count ||
      compare(a, b),
  );
  return {
    schemaVersion: 1,
    status: 'for_editorial_review_only',
    poemsScanned: poems.length,
    fullVersesScanned: fullVerses,
    candidateCount: qualified.length,
    candidates: qualified.slice(0, options.limit).map(([term, group]) => ({
      term,
      pendingOccurrences: group.count,
      distinctPoems: group.poems.size,
      examples: group.examples,
      // These meanings are references for review, not decisions about the new contexts.
      existingGlosses: (approved.get(term) ?? []).map(({ headword, meaning, source }) => ({
        headword,
        meaning,
        source,
      })),
    })),
  };
}
