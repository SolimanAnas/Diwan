import { describe, expect, it } from 'vitest';
import { parsePoetBios, validatePoetBios } from '../src/poet-bios';
import {
  POET_PROFILES,
  getPoetProfile,
  poetOfTheDaySlug,
  profileFromRecord,
} from '../src/poet-profiles';
import { loadPoetBios } from '../src/seed';

describe('poet biographies seed', () => {
  it('passes the policy check against the corpus', () => {
    const file = loadPoetBios();
    expect(file.poets).toHaveLength(POET_PROFILES.length);
  });

  it('rejects a biography for an unknown poet or without a source', () => {
    const file = parsePoetBios({
      sources: [
        { key: 'ref', kind: 'print_edition', title: 'مرجع', rightsStatus: 'public_domain' },
      ],
      poets: [
        {
          slug: 'nobody',
          source: 'missing',
          epithet: null,
          birthplace: null,
          bio: 'شاعر',
          life: 'سيرة',
          poetry: 'شعر',
          knownFor: [],
        },
      ],
    });
    expect(validatePoetBios(file, new Set(['someone']))).toEqual([
      '"nobody": not a poet in the corpus',
      '"nobody": unknown source "missing"',
    ]);
  });

  it('keeps each profile sourced and substantial', () => {
    for (const profile of POET_PROFILES) {
      expect(profile.bio.length).toBeGreaterThan(40);
      expect(profile.life.length).toBeGreaterThan(80);
      expect(profile.poetry.length).toBeGreaterThan(80);
      expect(profile.knownFor.length).toBeLessThanOrEqual(3);
      expect(profile.reference).not.toBe('');
    }
    expect(getPoetProfile('al-mutanabbi')?.epithet).toContain('مالئ الدنيا');
    expect(getPoetProfile('nobody')).toBeNull();
  });

  it('turns a poet record into a profile only when it has a biography', () => {
    const record = {
      slug: 'x',
      bioAr: null,
      bioLifeAr: null,
      bioPoetryAr: null,
      epithet: null,
      birthplace: null,
      knownFor: null,
      fameRank: null,
      reference: null,
    };
    expect(profileFromRecord(record)).toBeNull();
    expect(profileFromRecord({ ...record, bioAr: 'سيرة', fameRank: 3 })?.fameRank).toBe(3);
  });
});

describe('poetOfTheDaySlug', () => {
  const ranked = POET_PROFILES.map((profile) => profile.slug);

  it('is the same for a given day, and the shift steps to another poet', () => {
    expect(poetOfTheDaySlug('2026-12-09', ranked)).toBe(poetOfTheDaySlug('2026-12-09', ranked));
    expect(poetOfTheDaySlug('2026-12-09', ranked, 1)).not.toBe(
      poetOfTheDaySlug('2026-12-09', ranked, 0),
    );
    expect(poetOfTheDaySlug('2026-12-09', ['a', 'b'])).toMatch(/^[ab]$/);
    expect(poetOfTheDaySlug('2026-12-09', [])).toBeNull();
  });

  it('shows every poet once before any repeats', () => {
    const seen = new Set<string>();
    const start = Date.parse('2026-01-01T00:00:00Z');
    for (let i = 0; i < ranked.length; i++) {
      const day = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      seen.add(poetOfTheDaySlug(day, ranked)!);
    }
    expect(seen.size).toBe(ranked.length);
  });
});
