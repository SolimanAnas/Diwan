import { finalLetter, rhymeLetterClass } from '@workspace/arabic';
import { duelOpenings } from '@/content/duel-openings';
import type { ATTRIBUTION_LABELS } from '@/lib/labels';
import { DUEL_LETTERS } from './shared';

type Letter = (typeof DUEL_LETTERS)[number];

interface VerseRow {
  id: string;
  poem: string;
  position: number;
  poet: string | null;
  attribution: keyof typeof ATTRIBUTION_LABELS;
  sadr: string;
  ajuz: string | null;
  sadrNorm: string;
  firstLetter: string;
  rhymeLetter: string | null;
  plays: number | null;
}

export interface Opening {
  id: string;
  href: string;
  poet: string | null;
  attribution: VerseRow['attribution'];
  sadr: string;
  ajuz: string;
  reply: Letter;
  popular: boolean;
}

function isLetter(value: string | null): value is Letter {
  return DUEL_LETTERS.some((letter) => letter === value);
}

// The query only supplies counts for verses played by multiple people.
// Keep every editorial choice even when the five leaders are entirely different.
export function groupOpenings(rows: VerseRow[]): Record<Letter, Opening[]> {
  const groups = {} as Record<Letter, Opening[]>;
  for (const letter of DUEL_LETTERS) {
    const entries: Opening[] = [];
    groups[letter] = entries;
    const seen = new Set<string>();
    const candidates = rows.filter((row) => row.firstLetter === letter);
    const add = (row: VerseRow, popular: boolean) => {
      if (!row.ajuz || seen.has(row.sadrNorm)) return;
      const reply = row.rhymeLetter ? rhymeLetterClass(row.rhymeLetter) : finalLetter(row.ajuz);
      if (!isLetter(reply)) return;
      seen.add(row.sadrNorm);
      entries.push({
        id: row.id,
        href: `/poems/${row.poem}#v${row.position}`,
        poet: row.poet,
        attribution: row.attribution,
        sadr: row.sadr,
        ajuz: row.ajuz,
        reply,
        popular,
      });
    };

    const ranked = candidates
      .filter((row) => row.plays !== null)
      .sort((a, b) => Number(b.plays) - Number(a.plays) || a.id.localeCompare(b.id));
    for (const row of ranked) {
      if (entries.length === 5) break;
      add(row, true);
    }
    for (const [slug, position] of duelOpenings[letter]) {
      const pick = candidates.find((row) => row.poem === slug && row.position === position);
      if (pick) add(pick, false);
    }
  }
  return groups;
}
