'use client';

import { highlightSegments } from '@workspace/arabic';
import { useRef, useState } from 'react';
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
}: VerseProps) {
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
    startPosRef.current = { x: event.clientX, y: event.clientY };
    clearTimer();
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
          <span className="verse-hemistich verse-sadr">
            <Marked text={sadr} query={highlight} />
          </span>
          {ajuz ? (
            <>
              <span className="sr-only-copyable"> … </span>
              <span className="verse-gutter" aria-hidden="true" />
              <span className="verse-hemistich verse-ajuz">
                <Marked text={ajuz} query={highlight} />
              </span>
            </>
          ) : null}
        </p>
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
