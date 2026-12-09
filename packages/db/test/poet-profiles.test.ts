import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { POET_PROFILES, getPoetProfile, poetOfTheDaySlug } from '../src/poet-profiles';

const CORPUS = join(__dirname, '../seed/corpus');
const corpusPoets = new Set(
  readdirSync(CORPUS)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) =>
      (JSON.parse(readFileSync(join(CORPUS, name), 'utf8')).poets ?? []).map(
        (poet: { slug: string }) => poet.slug,
      ),
    ),
);

describe('poet profiles', () => {
  it('has unique slugs that all exist in the corpus', () => {
    const slugs = POET_PROFILES.map((profile) => profile.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.filter((slug) => !corpusPoets.has(slug))).toEqual([]);
  });

  it('keeps each profile short and sourced', () => {
    for (const profile of POET_PROFILES) {
      expect(profile.bio.length).toBeGreaterThan(40);
      expect(profile.bio.length).toBeLessThan(330);
      expect(profile.life.length).toBeGreaterThan(120);
      expect(profile.poetry.length).toBeGreaterThan(120);
      expect(profile.knownFor.length).toBeLessThanOrEqual(3);
      expect(profile.reference).not.toBe('');
    }
    expect(getPoetProfile('al-mutanabbi')?.epithet).toContain('مالئ الدنيا');
    expect(getPoetProfile('nobody')).toBeNull();
  });
});

describe('poetOfTheDaySlug', () => {
  const all = POET_PROFILES.map((profile) => profile.slug);

  it('is the same for a given day and only draws from available poets', () => {
    expect(poetOfTheDaySlug('2026-12-09', all)).toBe(poetOfTheDaySlug('2026-12-09', all));
    expect(poetOfTheDaySlug('2026-12-09', ['al-mutanabbi', 'jarir'])).toMatch(
      /^(al-mutanabbi|jarir)$/,
    );
    expect(poetOfTheDaySlug('2026-12-09', ['not-profiled'])).toBeNull();
  });

  it('shows every poet once before any repeats', () => {
    const seen = new Set<string>();
    const start = Date.parse('2026-01-01T00:00:00Z');
    for (let i = 0; i < all.length; i++) {
      const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      seen.add(poetOfTheDaySlug(day, all)!);
    }
    expect(seen.size).toBe(all.length);
  });
});
