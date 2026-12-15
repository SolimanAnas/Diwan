'use client';

import { useEffect, useId, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import type { MentionSuggestion } from '@/app/api/mentions/route';
import { mentionAt } from '@/lib/mentions';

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

interface MentionState {
  query: string;
  start: number;
  caret: number;
}

/** Suggestions for the handle being typed after @, fetched as the reader types. */
function useMentionSuggestions(mention: MentionState | null) {
  const [results, setResults] = useState<{ query: string; items: MentionSuggestion[] } | null>(
    null,
  );
  const cache = useRef(new Map<string, MentionSuggestion[]>());
  const query = mention?.query ?? null;

  useEffect(() => {
    if (query === null) return;
    const cached = cache.current.get(query);
    if (cached) {
      setResults({ query, items: cached });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/mentions?q=${encodeURIComponent(query)}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) {
            // A failure (rate limit, network, sign-out) is not "no matches": show nothing
            // now but leave the cache empty so the next keystroke asks again.
            setResults({ query, items: [] });
            return;
          }
          const body = (await response.json()) as { suggestions?: MentionSuggestion[] };
          const items = body.suggestions ?? [];
          cache.current.set(query, items);
          setResults({ query, items });
        })
        .catch(() => undefined);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  return query !== null && results?.query === query ? results.items : [];
}

/**
 * A textarea with a small formatting bar. The marks are plain text (see `lib/rich-text`), so the
 * field posts exactly what is typed; the bar only saves typing the marks. Typing @ suggests
 * readers to mention.
 */
export function FormattedTextarea({
  toolbarClassName = '',
  ...props
}: ComponentProps<'textarea'> & { toolbarClassName?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const [mention, setMention] = useState<MentionState | null>(null);
  const [active, setActive] = useState(0);
  const suggestions = useMentionSuggestions(mention);
  const open = mention !== null && suggestions.length > 0;
  const current = Math.min(active, Math.max(0, suggestions.length - 1));

  function track(area: HTMLTextAreaElement) {
    const caret = area.selectionStart;
    const found = area.selectionEnd === caret ? mentionAt(area.value, caret) : null;
    if (!found) {
      setMention(null);
      return;
    }
    if (mention?.query !== found.query) setActive(0);
    setMention({ ...found, caret });
  }

  function choose(suggestion: MentionSuggestion) {
    const area = ref.current;
    if (!area || !mention) return;
    area.setRangeText(`@${suggestion.handle} `, mention.start, mention.caret, 'end');
    area.focus();
    area.dispatchEvent(new Event('input', { bubbles: true }));
    setMention(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActive((current + step + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        choose(suggestions[current]!);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setMention(null);
        return;
      }
    }
    props.onKeyDown?.(event);
  }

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
      <div className="relative">
        <textarea
          ref={ref}
          {...props}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open ? `${listId}-${current}` : undefined}
          onKeyDown={onKeyDown}
          onInput={(event) => {
            track(event.currentTarget);
            props.onInput?.(event);
          }}
          onClick={(event) => {
            track(event.currentTarget);
            props.onClick?.(event);
          }}
          onBlur={(event) => {
            setMention(null);
            props.onBlur?.(event);
          }}
        />
        {open ? (
          <ul
            id={listId}
            role="listbox"
            aria-label="اقتراحات للإشارة"
            className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-(--radius-control) border border-line bg-surface p-1 shadow-lg shadow-ink/10"
          >
            {suggestions.map((suggestion, index) => (
              <li
                key={suggestion.handle}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === current}
                // Choose before the textarea loses focus.
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(suggestion);
                }}
                onMouseEnter={() => setActive(index)}
                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 ${
                  index === current ? 'bg-paper' : ''
                }`}
              >
                {suggestion.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={suggestion.avatarUrl}
                    alt=""
                    className="size-7 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid size-7 shrink-0 place-items-center rounded-full bg-paper text-sm text-ink-soft"
                  >
                    {suggestion.displayName.slice(0, 1)}
                  </span>
                )}
                <span className="min-w-0 truncate font-medium">{suggestion.displayName}</span>
                <bdi dir="ltr" className="ms-auto shrink-0 text-sm text-ink-soft">
                  @{suggestion.handle}
                </bdi>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
