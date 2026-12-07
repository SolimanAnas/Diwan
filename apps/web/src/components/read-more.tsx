'use client';

import type { PoetryLine } from '@workspace/db/rules';
import { useState } from 'react';
import { Poetry } from './poetry';

const buttonClass =
  'mt-1 inline-flex min-h-9 items-center text-sm font-medium text-rubric underline-offset-4 hover:underline';

/**
 * Long prose is cut to a few lines with «قراءة المزيد»; short text shows whole.
 * `collapsible` is off on a post's own page, where everything is shown.
 */
export function ReadMoreText({
  text,
  className = '',
  collapsible = true,
}: {
  text: string;
  className?: string;
  collapsible?: boolean;
}) {
  const long = collapsible && (text.length > 320 || text.split('\n').length > 6);
  const [open, setOpen] = useState(false);
  return (
    <div>
      <p className={`whitespace-pre-line ${className} ${long && !open ? 'line-clamp-6' : ''}`}>
        {text}
      </p>
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={buttonClass}
        >
          {open ? 'أقل' : 'قراءة المزيد…'}
        </button>
      ) : null}
    </div>
  );
}

/** Poetry of many lines shows the first few, then «قراءة المزيد». */
export function ReadMorePoetry({
  lines,
  shown = 4,
  collapsible = true,
}: {
  lines: PoetryLine[];
  shown?: number;
  collapsible?: boolean;
}) {
  const long = collapsible && lines.length > shown + 1;
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Poetry lines={long && !open ? lines.slice(0, shown) : lines} compact />
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={buttonClass}
        >
          {open ? 'أقل' : 'قراءة المزيد…'}
        </button>
      ) : null}
    </div>
  );
}
