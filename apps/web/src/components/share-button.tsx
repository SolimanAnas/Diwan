'use client';

import { useState } from 'react';
import { copyToClipboard } from '@/lib/clipboard';
import { UiIcon } from './ui-icon';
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
  appearance = 'default',
}: {
  title: string;
  text: string;
  /** Page to share; `null` shares the text alone (poems that have no page of their own). */
  path: string | null;
  verse?: Omit<ShareableVerse, 'sharePath'>;
  /** `pill` matches the reader toolbar's rounded buttons. */
  appearance?: 'default' | 'pill';
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  async function share() {
    if (verse && path) {
      setSheetOpen(true);
      return;
    }
    const url = path ? new URL(path, window.location.origin).toString() : null;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(url ? { title, text, url } : { title, text });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return;
      }
    }
    const copied = await copyToClipboard(url ?? text);
    if (copied) {
      setFailedUrl(null);
      setStatus('copied');
    } else {
      setFailedUrl(url ?? text);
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
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink-soft ${
            appearance === 'pill' ? 'rounded-full' : 'rounded-(--radius-control)'
          }`}
        >
          <UiIcon name="share" size="xs" />
          شارك
        </button>
        <span role="status" className="text-sm text-ink-soft">
          {status === 'copied'
            ? path
              ? 'نُسخ الرابط.'
              : 'نُسخ النص.'
            : status === 'failed'
              ? path
                ? 'انسخ الرابط:'
                : 'انسخ النص:'
              : ''}
        </span>
        {failedUrl ? (
          <code
            dir="ltr"
            className="select-all rounded border border-line bg-paper px-2 py-1 text-xs text-ink"
          >
            {failedUrl}
          </code>
        ) : null}
      </span>

      {verse && path && sheetOpen ? (
        <VerseShareSheet
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          verse={{ ...verse, sharePath: path }}
        />
      ) : null}
    </>
  );
}
