import { botProfile, type BotLevel } from '@/lib/duels/shared';

const TONE: Record<'green' | 'amber' | 'red', string> = {
  green: 'bg-success',
  amber: 'bg-gilt',
  red: 'bg-danger',
};

/** The practice opponent's level as a coloured dot (green, amber, red). */
export function BotLevelDot({
  level,
  className = '',
}: {
  level: BotLevel | string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2.5 shrink-0 rounded-full ${TONE[botProfile(level).tone]} ${className}`}
    />
  );
}
