import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CURATED_HERO_VERSE_REFS } from './hero-verses';

interface SeedPoem {
  key: string;
  slug?: string;
  publish: boolean;
  verification: { status: string };
  verses: { sadr: string; ajuz?: string }[];
}

const dir = fileURLToPath(new URL('../../../../packages/db/seed/corpus/', import.meta.url));
const poems = new Map<string, SeedPoem>();
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(`${dir}${file}`, 'utf8')) as { poems: SeedPoem[] };
  for (const poem of data.poems) poems.set(poem.slug ?? poem.key, poem);
}

describe('curated hero verses', () => {
  it('is a sizeable list with no repeated verse', () => {
    expect(CURATED_HERO_VERSE_REFS.length).toBeGreaterThan(150);
    const ids = CURATED_HERO_VERSE_REFS.map((r) => `${r.poemSlug}#${r.position}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only points at published, verified verses with both hemistichs', () => {
    const problems: string[] = [];
    for (const ref of CURATED_HERO_VERSE_REFS) {
      const poem = poems.get(ref.poemSlug);
      const verse = poem?.verses[ref.position - 1];
      if (!poem) problems.push(`${ref.poemSlug}: unknown poem`);
      else if (!poem.publish || poem.verification.status !== 'verified')
        problems.push(`${ref.poemSlug}: not published and verified`);
      else if (!verse?.ajuz) problems.push(`${ref.poemSlug}#${ref.position}: no verse or no ajuz`);
    }
    expect(problems).toEqual([]);
  });
});
