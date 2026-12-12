export interface VerseGloss {
  half: 'sadr' | 'ajuz';
  surface: string;
  headword: string;
  meaning: string;
  source: { label: string; href: string };
}

export interface GlossedVerse {
  sadr: string;
  ajuz: string;
  glosses: VerseGloss[];
}

export function glossKey(text: string) {
  // Vocalization is ignored for matching only. The displayed text stays untouched.
  return text.normalize('NFC').replace(/[\p{M}\u0640]/gu, '');
}

export function verseGlossSegments(
  text: string,
  glosses: readonly VerseGloss[],
  half: VerseGloss['half'],
) {
  const candidates = glosses
    .filter((gloss) => gloss.half === half)
    .map((gloss) => ({ gloss, words: glossKey(gloss.surface).trim().split(/\s+/u) }))
    .sort((a, b) => b.words.length - a.words.length);
  if (candidates.length === 0) return [{ text, gloss: undefined }];

  // Split but keep all separators. Only whitespace can join words in a glossed phrase.
  const parts = text.split(/([\p{L}\p{M}]+)/u);
  const segments: { text: string; gloss?: VerseGloss }[] = [];
  for (let i = 0; i < parts.length;) {
    const part = parts[i]!;
    if (!part) {
      i += 1;
      continue;
    }
    const match =
      i % 2 === 1
        ? candidates.find(({ words }) =>
            words.every(
              (word, index) =>
                glossKey(parts[i + index * 2] ?? '') === word &&
                (index === 0 || /^\s+$/u.test(parts[i + index * 2 - 1] ?? '')),
            ),
          )
        : undefined;
    if (!match) {
      segments.push({ text: part });
      i += 1;
      continue;
    }
    const end = i + match.words.length * 2 - 1;
    segments.push({ text: parts.slice(i, end).join(''), gloss: match.gloss });
    i = end;
  }
  return segments;
}
