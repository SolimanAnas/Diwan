import { describe, expect, it } from 'vitest';
import { isVerifiedArchiveHit, MAX_CURATED_PAIRS, pairKey, parseVersePairs } from './curated-pairs';

describe('parseVersePairs', () => {
  it('parses slug:position pairs', () => {
    expect(parseVersePairs('s2-807-73:28,al-mutanabbi-1:3')).toEqual([
      { slug: 's2-807-73', position: 28 },
      { slug: 'al-mutanabbi-1', position: 3 },
    ]);
  });
  it.each([
    null,
    '',
    'x',
    'slug:',
    ':3',
    'Slug:3',
    'a b:3',
    'a:-1',
    'a:1.5',
    'a:1234567',
    '../x:1',
  ])('rejects %j', (raw) => {
    expect(parseVersePairs(raw)).toBeNull();
  });
  it('rejects too many pairs', () => {
    const many = Array.from({ length: MAX_CURATED_PAIRS + 1 }, (_, i) => `a:${i + 1}`).join(',');
    expect(parseVersePairs(many)).toBeNull();
    expect(parseVersePairs(many.split(',').slice(0, MAX_CURATED_PAIRS).join(','))).toHaveLength(
      MAX_CURATED_PAIRS,
    );
  });
  it('builds stable keys', () => {
    expect(pairKey('a-b', 4)).toBe('a-b:4');
  });
});

describe('isVerifiedArchiveHit', () => {
  const hit = {
    poemSlug: 'a-b',
    position: 4,
    sadr: 'قِفا نَبكِ',
    ajuz: null,
    verificationStatus: 'unreviewed',
  };

  it('does not treat membership, or a different wording at the same position, as verification', () => {
    expect(isVerifiedArchiveHit(hit, {})).toBe(false);
    expect(isVerifiedArchiveHit(hit, { 'a-b:4': { sadr: 'قفا نبك', ajuz: null } })).toBe(false);
    expect(isVerifiedArchiveHit(hit, { 'a-b:4': { sadr: hit.sadr, ajuz: 'عجز مصحح' } })).toBe(
      false,
    );
    expect(isVerifiedArchiveHit(hit, { 'a-b:4': { sadr: hit.sadr, ajuz: null } })).toBe(true);
  });

  it('uses the installed edition status only when no live answer is available', () => {
    expect(isVerifiedArchiveHit(hit, null)).toBe(false);
    const verified = { ...hit, verificationStatus: 'verified' };
    expect(isVerifiedArchiveHit(verified, null)).toBe(true);
    expect(isVerifiedArchiveHit(verified, {})).toBe(false);
  });
});
