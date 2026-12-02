'use client';

import Link from 'next/link';
import { useLocalState } from '@/lib/client/store';
import { formatInteger } from '@/lib/format';

/** Total of everything saved in «مكتبتي» (kept in this browser). */
export function useSavedCount(): number {
  const { mine, saves } = useLocalState();
  return mine.verses.length + mine.poems.length + mine.poets.length + saves.length;
}

/**
 * The two halves of reading: the library everyone has, and the one you build.
 * Sits at the top of both pages so «مكتبتي» is one tap from the library tab.
 */
export function LibrarySwitch({ active }: { active: 'library' | 'mine' }) {
  const count = useSavedCount();
  const item = (on: boolean) =>
    `flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[0.6rem] px-3 text-base transition-colors ${
      on ? 'bg-surface font-semibold text-ink shadow-xs ring-1 ring-line' : 'text-ink-soft'
    }`;
  return (
    <nav
      aria-label="المكتبة"
      className="mb-6 flex gap-1 rounded-(--radius-control) border border-line bg-paper/70 p-1"
    >
      <Link
        href="/library/"
        aria-current={active === 'library' ? 'page' : undefined}
        className={item(active === 'library')}
      >
        المكتبة
      </Link>
      <Link
        href="/my-library/"
        aria-current={active === 'mine' ? 'page' : undefined}
        className={item(active === 'mine')}
      >
        مكتبتي
        {count > 0 ? (
          <span className="grid min-w-6 place-items-center rounded-full bg-rubric/12 px-1.5 text-xs font-semibold tabular-nums text-rubric">
            {formatInteger(count)}
          </span>
        ) : null}
      </Link>
    </nav>
  );
}

/** The home page row for «مكتبتي». */
export function MyLibraryDoor() {
  const count = useSavedCount();
  return (
    <Link href="/my-library/" className="index-door">
      <span className="index-door-body">
        <span className="index-door-title">مكتبتي</span>
        <span className="index-door-hint">
          {count > 0
            ? `${formatInteger(count)} محفوظًا من أبيات وقصائد وشعراء ومنشورات`
            : 'احفظ أبياتك وقصائدك المفضلة لتعود إليها'}
        </span>
      </span>
    </Link>
  );
}
