import type { PoetryLine } from '@workspace/db/rules';
import { Verse } from './verse';

/** Poetry entered by a reader, one verse per line. */
export function Poetry({
  lines,
  compact = false,
  className,
}: {
  lines: PoetryLine[];
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <Verse
          // Lines are immutable once published, so the index is a stable key.
          key={index}
          sadr={line.sadr}
          ajuz={line.ajuz}
          className={className ?? (compact ? 'verse-compact' : undefined)}
        />
      ))}
    </div>
  );
}
