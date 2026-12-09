'use client';

import { useRef, type ComponentProps } from 'react';

type Action = 'bold' | 'italic' | 'strike' | 'bullets' | 'quote';

const BUTTONS: { action: Action; label: string; glyph: React.ReactNode }[] = [
  { action: 'bold', label: 'غامق', glyph: <span className="font-bold">B</span> },
  { action: 'italic', label: 'مائل', glyph: <span className="italic">I</span> },
  { action: 'strike', label: 'يتوسطه خط', glyph: <span className="line-through">S</span> },
  {
    action: 'bullets',
    label: 'قائمة نقطية',
    glyph: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-none stroke-current">
        <path d="M9 6h11M9 12h11M9 18h11" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="4.5" cy="6" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="4.5" cy="18" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    action: 'quote',
    label: 'اقتباس',
    glyph: (
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 fill-current">
        <path d="M5 17h4l2-4V7H5v6h3zm8 0h4l2-4V7h-6v6h3z" />
      </svg>
    ),
  },
];

const WRAPPERS: Partial<Record<Action, string>> = { bold: '**', italic: '*', strike: '~~' };
const LINE_PREFIX: Partial<Record<Action, string>> = { bullets: '- ', quote: '> ' };

function apply(area: HTMLTextAreaElement, action: Action): void {
  const { selectionStart: start, selectionEnd: end, value } = area;
  const wrapper = WRAPPERS[action];
  if (wrapper) {
    const chosen = value.slice(start, end);
    area.setRangeText(`${wrapper}${chosen}${wrapper}`, start, end, 'end');
    // With nothing selected, leave the caret between the marks so typing continues inside them.
    if (chosen === '') area.setSelectionRange(start + wrapper.length, start + wrapper.length);
  } else {
    const prefix = LINE_PREFIX[action] ?? '';
    const from = value.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = value.indexOf('\n', end);
    const to = lineEnd === -1 ? value.length : lineEnd;
    const lines = value.slice(from, to).split('\n');
    const allMarked = lines.every((line) => line.startsWith(prefix));
    const next = lines
      .map((line) => (allMarked ? line.slice(prefix.length) : `${prefix}${line}`))
      .join('\n');
    area.setRangeText(next, from, to, 'select');
  }
  area.focus();
  // Tell React and any listeners that the value changed.
  area.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * A textarea with a small formatting bar. The marks are plain text (see `lib/rich-text`), so the
 * field posts exactly what is typed; the bar only saves typing the marks.
 */
export function FormattedTextarea({
  toolbarClassName = '',
  ...props
}: ComponentProps<'textarea'> & { toolbarClassName?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div>
      <div
        role="toolbar"
        aria-label="تنسيق النص"
        className={`flex flex-wrap items-center gap-1 ${toolbarClassName}`}
      >
        {BUTTONS.map((button) => (
          <button
            key={button.action}
            type="button"
            aria-label={button.label}
            title={button.label}
            // Keep the textarea's selection when the button is pressed.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => ref.current && apply(ref.current, button.action)}
            className="grid size-8 cursor-pointer place-items-center rounded-md border border-line bg-surface text-sm text-ink-soft transition-colors hover:border-ink-soft hover:text-ink"
          >
            {button.glyph}
          </button>
        ))}
      </div>
      <textarea ref={ref} {...props} />
    </div>
  );
}
