import { RANK_TIERS, rankForRating } from '@workspace/duel-engine';
import { describe, expect, it } from 'vitest';
import { RANK_SPRITE_MAP } from './rank-sprite';

describe('RankBadge sprite mapping', () => {
  it('maps all six rank tiers to unique sprite slots without showing the full sheet', () => {
    const seenIndices = new Set<number>();
    const seenPositions = new Set<string>();

    for (const tier of RANK_TIERS) {
      const spec = RANK_SPRITE_MAP[tier.id];
      expect(spec).toBeDefined();
      expect(spec.backgroundSize).not.toBe('100% auto');
      expect(spec.backgroundSize).not.toBe('contain');
      seenIndices.add(spec.index);
      seenPositions.add(spec.backgroundPosition);
    }

    expect(seenIndices.size).toBe(6);
    expect(seenPositions.size).toBe(6);
  });

  it('maps ratings across all thresholds to the matching sprite tier', () => {
    expect(RANK_SPRITE_MAP[rankForRating(0).id].index).toBe(0);
    expect(RANK_SPRITE_MAP[rankForRating(800).id].index).toBe(1);
    expect(RANK_SPRITE_MAP[rankForRating(1000).id].index).toBe(2);
    expect(RANK_SPRITE_MAP[rankForRating(1200).id].index).toBe(3);
    expect(RANK_SPRITE_MAP[rankForRating(1400).id].index).toBe(4);
    expect(RANK_SPRITE_MAP[rankForRating(1600).id].index).toBe(5);
  });
});
