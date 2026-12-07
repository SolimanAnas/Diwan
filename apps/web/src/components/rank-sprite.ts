import type { RankTierId } from '@workspace/duel-engine';

/** Badge art per rank (256×256 transparent webp). */
export const RANK_IMAGES: Record<RankTierId, { index: number; src: string }> = {
  novice: { index: 0, src: '/brand/rank-novice.webp' },
  narrator: { index: 1, src: '/brand/rank-narrator.webp' },
  poet: { index: 2, src: '/brand/rank-poet.webp' },
  knight: { index: 3, src: '/brand/rank-knight.webp' },
  prince: { index: 4, src: '/brand/rank-prince.webp' },
  legend: { index: 5, src: '/brand/rank-legend.webp' },
};

/** Accent colour of each rank, taken from its badge (used for progress bars). */
export const RANK_COLORS: Record<RankTierId, string> = {
  novice: '#B7791F',
  narrator: '#4B6A92',
  poet: '#1F7A5A',
  knight: '#B23A3A',
  prince: '#7A45B0',
  legend: '#D4A62A',
};
