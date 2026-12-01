import type { PoetryLine } from '@workspace/db/rules';
import { Verse } from './verse';

/** Poetry entered by a reader, one verse per line. */
export function Poetry({ lines, compact = false }: { lines: PoetryLine[]; compact?: boolean }) {
  return (
    <div className="space-y-3">
      {lines.map((line, index) => (
        <Verse
          // Lines are immutable once published, so the index is a stable key.
          key={index}
          sadr={line.sadr}
          ajuz={line.ajuz}
          className={compact ? 'verse-compact' : undefined}
        />
      ))}
    </div>
  );
}
