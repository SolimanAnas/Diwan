import { rankForRating, type RankTierId } from '@workspace/duel-engine';
import { formatInteger } from '@/lib/format';
import { RANK_SPRITE_MAP } from './rank-sprite';

const TIER_STYLES: Record<RankTierId, string> = {
  novice: 'border-line bg-paper/80 text-ink-soft',
  narrator: 'border-line bg-surface text-ink',
  poet: 'border-gilt/40 bg-gilt/10 text-ink',
  knight: 'border-gilt/60 bg-gilt/15 text-gilt',
  prince: 'border-rubric/45 bg-rubric/10 text-rubric',
  legend: 'border-rubric bg-rubric/15 text-rubric font-semibold',
};

const SPRITE_SIZES = {
  sm: 'h-7 w-4',
  md: 'h-9 w-5',
  lg: 'h-14 w-8',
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
  const sprite = RANK_SPRITE_MAP[tier.id];
  const label = `${tier.nameAr} (${formatInteger(rating)})`;

  const icon = (
    <span
      role="img"
      aria-label={iconOnly ? label : undefined}
      aria-hidden={!iconOnly}
      data-rank-tier={tier.id}
      className={`inline-block shrink-0 bg-no-repeat ${SPRITE_SIZES[size]}`}
      style={{
        backgroundImage: "url('/brand/rank-badges.png')",
        backgroundSize: sprite.backgroundSize,
        backgroundPosition: sprite.backgroundPosition,
      }}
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
