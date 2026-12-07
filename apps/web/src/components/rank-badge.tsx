import { rankForRating, type RankTierId } from '@workspace/duel-engine';
import { formatInteger } from '@/lib/format';
import Image from 'next/image';
import { RANK_IMAGES } from './rank-sprite';

const TIER_STYLES: Record<RankTierId, string> = {
  novice: 'border-line bg-paper/80 text-ink-soft',
  narrator: 'border-line bg-surface text-ink',
  poet: 'border-gilt/40 bg-gilt/10 text-ink',
  knight: 'border-gilt/60 bg-gilt/15 text-gilt',
  prince: 'border-rubric/45 bg-rubric/10 text-rubric',
  legend: 'border-rubric bg-rubric/15 text-rubric font-semibold',
};

const SPRITE_SIZES = {
  sm: 'size-7',
  md: 'size-9',
  lg: 'size-28',
} as const;

export function RankBadge({
  rating,
  showRating = false,
  size = 'sm',
  iconOnly = false,
  dot = false,
}: {
  rating: number;
  showRating?: boolean;
  size?: keyof typeof SPRITE_SIZES;
  iconOnly?: boolean;
  /** Show the rating as «• ١٠٠٠» instead of «(١٠٠٠)». */
  dot?: boolean;
}) {
  const tier = rankForRating(rating);
  const art = RANK_IMAGES[tier.id];
  const label = `${tier.nameAr} (${formatInteger(rating)})`;

  const icon = (
    <Image
      src={art.src}
      alt={iconOnly ? label : ''}
      width={256}
      height={256}
      sizes={size === 'lg' ? '112px' : '40px'}
      data-rank-tier={tier.id}
      className={`shrink-0 object-contain ${SPRITE_SIZES[size]}`}
    />
  );

  if (iconOnly) return icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ps-1.5 pe-2.5 py-0.5 text-xs ${TIER_STYLES[tier.id]}`}
      title={label}
      aria-label={label}
    >
      {icon}
      <span>{tier.nameAr}</span>
      {showRating ? (
        <span className="tabular-nums opacity-80">
          {dot ? `• ${formatInteger(rating)}` : `(${formatInteger(rating)})`}
        </span>
      ) : null}
    </span>
  );
}
