import { RANK_TIERS, rankForRating } from '@workspace/duel-engine';
import { describe, expect, it } from 'vitest';
import { RANK_IMAGES } from './rank-sprite';

describe('RankBadge images', () => {
  it('maps all six rank tiers to unique images', () => {
    const srcs = new Set<string>();
    for (const tier of RANK_TIERS) {
      expect(RANK_IMAGES[tier.id]).toBeDefined();
      srcs.add(RANK_IMAGES[tier.id].src);
    }
    expect(srcs.size).toBe(6);
  });

  it('maps ratings across all thresholds to the matching tier image', () => {
    expect(RANK_IMAGES[rankForRating(0).id].index).toBe(0);
    expect(RANK_IMAGES[rankForRating(800).id].index).toBe(1);
    expect(RANK_IMAGES[rankForRating(1000).id].index).toBe(2);
    expect(RANK_IMAGES[rankForRating(1200).id].index).toBe(3);
    expect(RANK_IMAGES[rankForRating(1400).id].index).toBe(4);
    expect(RANK_IMAGES[rankForRating(1600).id].index).toBe(5);
  });
});
