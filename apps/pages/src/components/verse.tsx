interface VerseProps {
  sadr: string;
  ajuz: string | null;
  className?: string;
}

/**
 * One verse (بيت). Canonical text is rendered exactly as stored. The hidden
 * separator keeps the two hemistichs distinct for screen readers and when the
 * verse is copied.
 */
export function Verse({ sadr, ajuz, className }: VerseProps) {
  return (
    <div className={['verse', className].filter(Boolean).join(' ')}>
      <p className="verse-line">
        <span className="verse-hemistich verse-sadr">{sadr}</span>
        {ajuz ? (
          <>
            <span className="sr-only-copyable"> … </span>
            <span className="verse-gutter" aria-hidden="true" />
            <span className="verse-hemistich verse-ajuz">{ajuz}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}
