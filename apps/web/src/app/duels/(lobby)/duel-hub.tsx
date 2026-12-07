'use client';

import { useState, type ReactNode } from 'react';
import { SegmentedControl } from '@/components/segmented-control';
import { Button } from '@/components/ui/button';
import { NewDuelForm, type DuelOpponent } from './new-duel-form';
import { RankedQueueCard } from './ranked-queue-card';

type Tab = 'ranked' | 'custom';

const TABS = [
  { value: 'ranked', label: 'المنافسة المُصنّفة' },
  { value: 'custom', label: 'سجال مخصّص' },
] as const;

/**
 * The lobby's two ways in, one at a time so the page stays short: a ranked search, or a
 * custom duel. The reader's own duels (server-rendered) sit above when there are any,
 * and below with a friendly empty state when there are none.
 */
export function DuelHub({
  initialRating,
  duelList,
}: {
  initialRating: number;
  /** The reader's duels, or null when there are none yet. */
  duelList: ReactNode | null;
}) {
  const [tab, setTab] = useState<Tab>('ranked');
  const [opponent, setOpponent] = useState<DuelOpponent>('friend');

  function tryBot() {
    setTab('custom');
    setOpponent('library');
    window.setTimeout(() => {
      document
        .getElementById('duel-start')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }

  return (
    <>
      {duelList}

      <div className="mt-5">
        <SegmentedControl
          asTabs
          label="طريقة السجال"
          value={tab}
          onChange={setTab}
          options={TABS}
        />
      </div>

      <div role="tabpanel" hidden={tab !== 'ranked'} className="mt-4">
        <RankedQueueCard initialRating={initialRating} />
      </div>

      <section
        role="tabpanel"
        aria-labelledby="new-duel"
        hidden={tab !== 'custom'}
        className="mt-4 rounded-(--radius-sheet) border border-line bg-surface p-4 sm:p-6"
      >
        <h2 id="new-duel" className="sr-only">
          سجال جديد
        </h2>
        <NewDuelForm opponent={opponent} onOpponentChange={setOpponent} />
      </section>

      {duelList === null ? (
        <section aria-labelledby="my-duels" className="mt-8">
          <h2 id="my-duels" className="font-verse text-2xl font-bold">
            سجالاتك
          </h2>
          <div className="mt-3 flex flex-col items-center gap-3 rounded-(--radius-sheet) border border-line bg-surface px-5 py-6 text-center">
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-9 fill-none stroke-ink-soft"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
              <path d="M20 9.5a2 2 0 0 1 1 1.7V17a1 1 0 0 1-1 1h-1v2.5L16 18h-3" />
            </svg>
            <p className="text-ink-soft">لم تساجل أحدًا بعد.</p>
            <Button variant="secondary" onClick={tryBot} className="min-h-11">
              جرّب ضد خصم افتراضي
            </Button>
          </div>
        </section>
      ) : null}
    </>
  );
}
