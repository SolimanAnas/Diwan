'use client';

import { useState, type ReactNode } from 'react';
import { SegmentedControl } from '@/components/segmented-control';
import { VoiceModelPrompt } from '@/components/voice-model-prompt';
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
 * custom duel. Active turns are surfaced above `RankLevelCard` on the page, so the launcher
 * stays within thumb reach and `duelList` (or its empty state) sits cleanly beneath it.
 */
export function DuelHub({
  initialRating,
  duelList,
}: {
  initialRating: number;
  /** The reader's duels, or null when there are none yet. */
  duelList: ReactNode | null;
}) {
  const [tab, setTab] = useState<Tab>('custom');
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
      <VoiceModelPrompt className="mt-4" />
      <section aria-labelledby="start-duel-heading" className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="start-duel-heading" className="font-brand text-xl font-bold">
            ابدأ السجال
          </h2>
          <span className="text-xs text-ink-soft">
            {tab === 'ranked' ? 'خصم بمستواك · نقاط تصنيف' : 'ضد صديق أو خصم المكتبة'}
          </span>
        </div>

        <SegmentedControl
          asTabs
          label="طريقة السجال"
          value={tab}
          onChange={setTab}
          options={TABS}
        />

        <div role="tabpanel" hidden={tab !== 'ranked'} className="mt-3">
          <RankedQueueCard initialRating={initialRating} />
        </div>

        <div
          role="tabpanel"
          aria-labelledby="new-duel"
          hidden={tab !== 'custom'}
          className="manuscript-frame mt-2.5 p-3 sm:p-5"
        >
          <h3 id="new-duel" className="sr-only">
            سجال جديد
          </h3>
          <NewDuelForm opponent={opponent} onOpponentChange={setOpponent} />
        </div>
      </section>

      {duelList ?? (
        <section aria-labelledby="my-duels" className="mt-6">
          <div className="manuscript-frame flex flex-col items-center gap-3 px-5 py-6 text-center">
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-8 fill-none stroke-ink-soft"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
              <path d="M13 19l6-6" />
              <path d="M16 16l4 4" />
              <path d="M19 21l2-2" />
              <path d="M12 9L18 3h3v3l-6 6" />
              <path d="M9 12l-2.5 2.5" />
              <path d="M12 15l-2.5 2.5" />
              <path d="M5 13l6 6" />
              <path d="M8 16l-4 4" />
              <path d="M3 19l2 2" />
            </svg>
            <div>
              <h2 id="my-duels" className="font-brand text-xl font-bold">
                سجالاتك
              </h2>
              <p className="mt-0.5 text-sm text-ink-soft">
                لم تساجل أحدًا بعد. ابدأ جولة تدريبية سريعة:
              </p>
            </div>
            <Button variant="secondary" onClick={tryBot} className="min-h-10">
              جرّب ضد خصم افتراضي
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
