import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { firstLetter, normalizeForSearch, splitVerse } from '@workspace/arabic';
import { describe, expect, it } from 'vitest';
import { duelOpenings } from '@/content/duel-openings';
import { groupOpenings } from './openings';
import { DUEL_LETTERS } from './shared';

interface SeedPoem {
  key: string;
  slug?: string;
  publish: boolean;
  verification: { status: string };
  verses: { sadr: string; ajuz?: string }[];
}

describe('duel helper', () => {
  it('has six distinct, complete, verified lines that start with each playable letter', () => {
    const dir = fileURLToPath(new URL('../../../../../packages/db/seed/corpus/', import.meta.url));
    const poems = new Map<string, SeedPoem>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const data = JSON.parse(readFileSync(dir + file, 'utf8')) as { poems: SeedPoem[] };
      for (const poem of data.poems) poems.set(poem.slug ?? poem.key, poem);
    }
    for (const letter of DUEL_LETTERS) {
      const starts = new Set<string>();
      for (const [slug, position] of duelOpenings[letter]) {
        const poem = poems.get(slug);
        expect(poem?.publish, slug).toBe(true);
        expect(poem?.verification.status, slug).toBe('verified');
        const verse = poem!.verses[position - 1]!;
        expect(verse.ajuz, slug).toBeTruthy();
        expect(firstLetter(verse.sadr)?.letter, slug).toBe(letter);
        expect(splitVerse(`${verse.sadr} * ${verse.ajuz}`)).toMatchObject({
          sadr: verse.sadr,
          ajuz: verse.ajuz,
        });
        starts.add(normalizeForSearch(verse.sadr));
      }
      expect(starts.size, letter).toBe(6);
    }
  });

  it('leads with up to five distinct frequently played lines, then retains the other picks', () => {
    const picks = duelOpenings['ق'].map(([poem, position], i) => ({
      poem,
      position,
      id: `pick-${i}`,
      sadrNorm: `start-${i}`,
      sadr: 'قفا نبك من ذكرى حبيب ومنزل',
      ajuz: 'بسقط اللوى بين الدخول فحومل',
      attribution: 'established' as const,
      poet: 'امرؤ القيس',
      firstLetter: 'ق',
      rhymeLetter: null,
      plays: null,
    }));
    const initial = groupOpenings(picks).ق;
    expect(initial).toHaveLength(6);
    expect(initial.every((row) => !row.popular && row.reply === 'ل')).toBe(true);
    const played = [2, 6, 4, 3, 5].map((plays) => ({
      ...picks[0]!,
      poem: 'other',
      id: `played-${plays}`,
      sadrNorm: `other-${plays}`,
      plays,
    }));
    const entries = groupOpenings([
      ...picks.slice(1),
      ...played,
      { ...picks[0]!, plays: 9, rhymeLetter: 'ى' },
      { ...picks[0]!, id: 'other-edition', poem: 'edition', plays: 8 },
    ]).ق;
    expect(entries.filter((v) => v.popular).map((v) => v.id)).toEqual([
      'pick-0',
      'played-6',
      'played-5',
      'played-4',
      'played-3',
    ]);
    expect(entries[0]?.reply).toBe('ا');
    expect(entries.slice(5).map((item) => item.id)).toEqual(picks.slice(1).map((v) => v.id));
  });
});
