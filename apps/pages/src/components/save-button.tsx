'use client';

import { toggle, updateState, useLocalState } from '@/lib/client/store';

type Kind = 'verses' | 'poems' | 'poets';

/** Adds an item to «مكتبتي» (kept in this browser). */
export function SaveButton({ kind, id, label }: { kind: Kind; id: string; label: string }) {
  const { mine } = useLocalState();
  const saved = mine[kind].includes(id);
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() =>
        updateState((s) => ({ ...s, mine: { ...s.mine, [kind]: toggle(s.mine[kind], id) } }))
      }
      className={`inline-flex min-h-11 items-center gap-2 rounded-(--radius-control) border px-4 text-sm ${
        saved
          ? 'border-rubric bg-rubric/10 font-semibold'
          : 'border-line bg-surface hover:border-ink-soft'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-5"
        fill={saved ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      >
        <path d="M6 4h12v16l-6-4-6 4z" />
      </svg>
      {saved ? `في مكتبتي: ${label}` : `احفظ ${label}`}
    </button>
  );
}

/** A small save control for a verse in a poem. */
export function SaveVerse({ id }: { id: string }) {
  const { mine } = useLocalState();
  const saved = mine.verses.includes(id);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? 'إزالة البيت من مكتبتي' : 'احفظ البيت في مكتبتي'}
      onClick={() =>
        updateState((s) => ({ ...s, mine: { ...s.mine, verses: toggle(s.mine.verses, id) } }))
      }
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-soft hover:bg-ink/5 hover:text-ink"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-5"
        fill={saved ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      >
        <path d="M6 4h12v16l-6-4-6 4z" />
      </svg>
    </button>
  );
}
