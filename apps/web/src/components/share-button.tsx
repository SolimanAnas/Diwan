'use client';

import { useState } from 'react';
import { VerseShareSheet, type ShareableVerse } from './verse-share-sheet';

/**
 * Shares a page with the system share sheet where available (phones), and
 * copies the link otherwise. When `verse` is supplied, opens the verse share
 * sheet with Text, Image (PNG card), and Link options.
 */
export function ShareButton({
  title,
  text,
  path,
  verse,
}: {
  title: string;
  text: string;
  path: string;
  verse?: Omit<ShareableVerse, 'sharePath'>;
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [sheetOpen, setSheetOpen] = useState(false);

  async function share() {
    if (verse) {
      setSheetOpen(true);
      return;
    }
    const url = new URL(path, window.location.origin).toString();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    setTimeout(() => setStatus('idle'), 4000);
  }

  return (
    <>
      <span className="inline-flex items-center gap-2">
        <button
          type="button"
          onClick={share}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-(--radius-control) border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink-soft"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4">
            <path
              d="M10 3v10M6 7l4-4 4 4M4 12v4h12v-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          شارك
        </button>
        <span role="status" className="text-sm text-ink-soft">
          {status === 'copied' ? 'نُسخ الرابط.' : status === 'failed' ? 'تعذّر نسخ الرابط.' : ''}
        </span>
      </span>

      {verse && sheetOpen ? (
        <VerseShareSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          verse={{ ...verse, sharePath: path }}
        />
      ) : null}
    </>
  );
}
