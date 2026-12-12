'use client';

import { highlightSegments } from '@workspace/arabic';
import { useId, useRef, useState } from 'react';
import { verseGlossSegments, type VerseGloss } from '@/lib/verse-gloss-segments';
import { VerseShareSheet } from './verse-share-sheet';

interface VerseProps {
  verseId?: string;
  sadr: string;
  ajuz: string | null;
  className?: string;
  poetName?: string | null;
  poemTitle?: string | null;
  sharePath?: string | null;
  /** Search query whose words are marked in the verse text. */
  highlight?: string;
  /** Contextual notes, kept off linked search/previews so buttons never nest in links. */
  glosses?: readonly VerseGloss[];
}

const LONG_PRESS_MS = 480;
const MOVE_THRESHOLD_PX = 10;

/**
 * One verse (بيت). Canonical text is rendered exactly as stored. The hidden
 * separator keeps the two hemistichs distinct for screen readers and when the
 * verse is copied. Long-pressing a verse opens the share sheet (text / image).
 */
export function Verse({
  verseId,
  sadr,
  ajuz,
  className,
  poetName,
  poemTitle,
  sharePath,
  highlight,
  glosses,
}: VerseProps) {
  const glossPanelId = useId();
  const [selectedGloss, setSelectedGloss] = useState<VerseGloss | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const didLongPressRef = useRef(false);

  function clearTimer() {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    didLongPressRef.current = false;
    clearTimer();
    if (event.target instanceof Element && event.target.closest('[data-verse-gloss]')) return;
    startPosRef.current = { x: event.clientX, y: event.clientY };
    timerRef.current = setTimeout(() => {
      didLongPressRef.current = true;
      timerRef.current = null;
      setShareOpen(true);
    }, LONG_PRESS_MS);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!startPosRef.current || timerRef.current === null) return;
    const dx = event.clientX - startPosRef.current.x;
    const dy = event.clientY - startPosRef.current.y;
    if (Math.hypot(dx, dy) > MOVE_THRESHOLD_PX) {
      clearTimer();
    }
  }

  function handleClickCapture(event: React.MouseEvent<HTMLDivElement>) {
    if (didLongPressRef.current) {
      event.preventDefault();
      event.stopPropagation();
      didLongPressRef.current = false;
    }
  }

  function handleContextMenu(event: React.MouseEvent<HTMLDivElement>) {
    if (didLongPressRef.current) {
      event.preventDefault();
    }
  }

  function renderHalf(text: string, half: VerseGloss['half']) {
    if (!glosses?.length || highlight) return <Marked text={text} query={highlight} />;
    return verseGlossSegments(text, glosses, half).map(({ text: part, gloss }, index) =>
      gloss ? (
        <button
          key={index}
          type="button"
          data-verse-gloss
          className="inline cursor-pointer select-text rounded-sm text-rubric underline decoration-dotted underline-offset-4 hover:decoration-solid focus-visible:outline-2 focus-visible:outline-offset-2"
          aria-label={`معنى ${part}`}
          aria-controls={glossPanelId}
          aria-expanded={selectedGloss === gloss}
          onClick={() => setSelectedGloss((current) => (current === gloss ? null : gloss))}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && selectedGloss) setSelectedGloss(null);
          }}
        >
          {part}
        </button>
      ) : (
        part
      ),
    );
  }

  return (
    <>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={clearTimer}
        onPointerCancel={clearTimer}
        onPointerLeave={clearTimer}
        onClickCapture={handleClickCapture}
        onContextMenu={handleContextMenu}
        className={['verse select-text [-webkit-touch-callout:none]', className]
          .filter(Boolean)
          .join(' ')}
      >
        <p className="verse-line">
          <span className="verse-hemistich verse-sadr">{renderHalf(sadr, 'sadr')}</span>
          {ajuz ? (
            <>
              <span className="sr-only-copyable"> … </span>
              <span className="verse-gutter" aria-hidden="true" />
              <span className="verse-hemistich verse-ajuz">{renderHalf(ajuz, 'ajuz')}</span>
            </>
          ) : null}
        </p>
        {glosses?.length && !highlight ? (
          <>
            <span className="sr-only" role="status">
              {selectedGloss ? `${selectedGloss.headword}: ${selectedGloss.meaning}` : ''}
            </span>
            <div
              id={glossPanelId}
              data-verse-gloss
              hidden={!selectedGloss}
              role="region"
              aria-label="المعنى في هذا البيت"
              className="mt-3 rounded-xl border border-line bg-surface p-3 font-sans text-sm leading-relaxed text-ink wrap-anywhere"
            >
              {selectedGloss ? (
                <>
                  <p>
                    <strong>{selectedGloss.headword}</strong>
                    {': '}
                    {selectedGloss.meaning}
                  </p>
                  <a
                    href={selectedGloss.source.href}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block py-1 text-ink-soft underline"
                  >
                    {selectedGloss.source.label}
                  </a>
                </>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {shareOpen ? (
        <VerseShareSheet
          open={shareOpen}
          onOpenChange={setShareOpen}
          verse={{ verseId, sadr, ajuz, poetName, poemTitle, sharePath }}
        />
      ) : null}
    </>
  );
}

/** The text with the words of a search query marked, or the text as is without a query. */
function Marked({ text, query }: { text: string; query?: string }) {
  if (!query) return text;
  return highlightSegments(text, query).map((segment, index) =>
    segment.match ? (
      <mark key={index} className="search-match">
        {segment.text}
      </mark>
    ) : (
      segment.text
    ),
  );
}
