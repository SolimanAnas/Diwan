'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { ShareButton } from '@/components/share-button';
import { UiIcon } from '@/components/ui-icon';
import { Verse } from '@/components/verse';
import { copyToClipboard } from '@/lib/clipboard';
import type { Opening } from '@/lib/duels/openings';
import { DUEL_LETTERS } from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';
import { ATTRIBUTION_LABELS } from '@/lib/labels';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

const first = () => DUEL_LETTERS[0];
function currentLetter() {
  return (
    DUEL_LETTERS.find((letter) => window.location.hash === '#' + encodeURIComponent(letter)) ??
    first()
  );
}

function CopyVerse({ verse }: { verse: Opening }) {
  const [label, setLabel] = useState('نسخ البيت');
  async function copy() {
    const ok = await copyToClipboard(`${verse.sadr} * ${verse.ajuz}`);
    setLabel(ok ? 'نُسخ البيت' : 'تعذّر النسخ');
    setTimeout(() => setLabel('نسخ البيت'), 2500);
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-medium hover:text-rubric"
    >
      <UiIcon name="copy" size="xs" />
      <span aria-live="polite">{label}</span>
    </button>
  );
}

export function LetterGuide({
  groups,
  title,
}: {
  title: string;
  groups: Record<(typeof DUEL_LETTERS)[number], Opening[]>;
}) {
  const selected = useSyncExternalStore(subscribe, currentLetter, first);
  const entries = groups[selected];
  return (
    <>
      <header className="mb-4 px-2">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Link href="/library" className="text-sm font-medium text-rubric hover:underline">
            مكتبة ديوان
          </Link>
          <ShareButton
            title={title}
            text={`${title} · حرف ${selected}`}
            path={`/duel-helper#${selected}`}
          />
        </div>
        <h1 className="font-verse text-3xl font-bold leading-snug sm:text-4xl">{title}</h1>
        <p className="mt-1 leading-relaxed text-ink-soft">
          اختر حرفًا لتجد أبياتًا تبدأ به. ولتتابع المساجلة، اضغط على حرف الردّ تحت البيت.
        </p>
      </header>
      <nav aria-label="حرف البداية" className="grid grid-cols-7 gap-1 sm:grid-cols-14 sm:gap-2">
        {DUEL_LETTERS.map((letter) => (
          <a
            key={letter}
            id={letter}
            href={`#${letter}`}
            aria-current={letter === selected ? 'location' : undefined}
            className={`flex min-h-11 scroll-mt-72 items-center justify-center rounded-(--radius-control) border font-verse text-2xl font-bold sm:scroll-mt-52 ${
              selected === letter
                ? 'border-action bg-action text-on-action shadow-xs'
                : 'border-line bg-surface hover:border-rubric hover:text-rubric'
            }`}
          >
            {letter}
          </a>
        ))}
      </nav>
      <div className="my-4 flex items-center justify-between gap-2 px-2">
        <h2 aria-live="polite" className="font-verse text-2xl font-bold text-rubric">
          أبيات تبدأ بحرف {selected}
        </h2>
        <span className="text-sm text-ink-soft">
          {selected === 'ا' ? 'أ، إ، آ، ا' : 'مختارات ديوان'}
        </span>
      </div>
      <ol className="manuscript-frame divide-y divide-line px-3 sm:px-5">
        {entries.map((verse, index) => (
          <li key={verse.id} className="pt-3 pb-1">
            <div className="mb-1 flex flex-wrap items-center gap-x-2 text-sm text-ink-soft">
              <span className="font-semibold text-rubric">{formatInteger(index + 1)}</span>
              <span>
                {verse.attribution !== 'established' ? ATTRIBUTION_LABELS[verse.attribution] : null}
                {verse.attribution !== 'established' && verse.poet ? ' · ' : null}
                {verse.poet}
              </span>
              {verse.popular ? (
                <span className="rounded-full bg-rubric/10 px-2 py-1 text-xs text-rubric">
                  من الأكثر استخدامًا في السجال
                </span>
              ) : null}
            </div>
            <blockquote>
              <Verse
                verseId={verse.id}
                poetName={verse.poet}
                sadr={verse.sadr}
                ajuz={verse.ajuz}
                sharePath={`/verses/${verse.id}`}
              />
            </blockquote>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-sm">
              <a
                href={`#${verse.reply}`}
                className="inline-flex min-h-11 items-center gap-1.5 font-medium text-rubric hover:underline"
              >
                الردّ بحرف
                <span className="inline-grid size-8 place-items-center rounded-full bg-rubric/10 font-verse text-xl font-bold">
                  {verse.reply}
                </span>
              </a>
              <CopyVerse verse={verse} />
              <Link
                href={verse.href}
                prefetch={false}
                className="inline-flex min-h-11 items-center gap-1.5 text-ink-soft hover:underline"
              >
                القصيدة <span aria-hidden="true">←</span>
              </Link>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center justify-between gap-2 px-2 text-sm font-medium text-rubric">
        <a className="inline-flex min-h-11 items-center hover:underline" href={`#${selected}`}>
          اختيار حرف آخر ↑
        </a>
        <Link
          className="inline-flex min-h-11 items-center hover:underline"
          prefetch={false}
          href={`/library?start=${selected}&verified=1`}
        >
          المزيد بحرف {selected} في المكتبة
        </Link>
      </div>
    </>
  );
}
