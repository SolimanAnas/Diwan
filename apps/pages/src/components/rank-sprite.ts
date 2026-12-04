import type { RankTierId } from '@workspace/duel-engine';

export interface RankSpriteSpec {
  index: number;
  backgroundSize: string;
  backgroundPosition: string;
}

/**
 * Exact non-uniform sprite coordinates for `/brand/rank-badges.png` (1024x341 RGBA).
 * Each badge's center is aligned without bleeding into neighboring badges.
 */
export const RANK_SPRITE_MAP: Record<RankTierId, RankSpriteSpec> = {
  novice: { index: 0, backgroundSize: '595.35% auto', backgroundPosition: '0.06% 50%' },
  narrator: { index: 1, backgroundSize: '595.35% auto', backgroundPosition: '19.84% 50%' },
  poet: { index: 2, backgroundSize: '595.35% auto', backgroundPosition: '39.79% 50%' },
  knight: { index: 3, backgroundSize: '595.35% auto', backgroundPosition: '59.51% 50%' },
  prince: { index: 4, backgroundSize: '595.35% auto', backgroundPosition: '79.23% 50%' },
  legend: { index: 5, backgroundSize: '581.82% auto', backgroundPosition: '99.76% 50%' },
};
