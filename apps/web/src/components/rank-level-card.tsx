'use client';

import { progressToNextRank, RANK_TIERS } from '@workspace/duel-engine';
import { Dialog } from 'radix-ui';
import { useEffect, useState, type ReactNode } from 'react';
import { formatInteger } from '@/lib/format';
import { RankBadge } from './rank-badge';
import { RANK_COLORS } from './rank-sprite';

function rangeLabel(min: number, max: number | null): string {
  return max === null
    ? `${formatInteger(min)} فأكثر`
    : `${formatInteger(min)} – ${formatInteger(max)}`;
}

/**
 * The reader's duel level, always visible on the duel page: rank, rating, progress to the
 * next rank, and a sheet listing every rank with its icon and rating range.
 */
export function RankLevelCard({
  rating,
  xp,
  actions,
}: {
  rating: number;
  xp: number;
  actions?: ReactNode;
}) {
  const progress = progressToNextRank(rating);
  // Fill from empty on arrival so the bar visibly grows to the reader's progress.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(progress.progressPct));
    return () => cancelAnimationFrame(frame);
  }, [progress.progressPct]);
  const currentIndex = RANK_TIERS.findIndex((tier) => tier.id === progress.current.id);

  return (
    <section
      aria-labelledby="my-level"
      className="manuscript-frame p-4"
      data-testid="rank-level-card"
    >
      <div className="flex items-center gap-3">
        <RankBadge rating={rating} iconOnly size="lg" />
        <div className="min-w-0 flex-1">
          <h2 id="my-level" className="text-xs font-medium text-ink-soft">
            مستواك في السجال
          </h2>
          <p className="font-verse text-2xl font-bold leading-tight">{progress.current.nameAr}</p>
          <p className="text-xs text-ink-soft tabular-nums">
            {formatInteger(rating)} نقطة · {formatInteger(xp)} XP
          </p>
        </div>
      </div>

      <div className="mt-3">
        <div
          role="progressbar"
          aria-valuenow={progress.progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="التقدّم نحو المستوى التالي"
          className="h-3 w-full overflow-hidden rounded-full bg-line/70"
        >
          <div
            className="level-bar h-full rounded-full motion-reduce:transition-none"
            style={{
              width: `${shown}%`,
              backgroundImage: `linear-gradient(to left, ${RANK_COLORS[progress.current.id]}, ${
                RANK_COLORS[progress.next?.id ?? progress.current.id]
              })`,
              minWidth: '0.75rem',
            }}
          />
        </div>
        <p className="mt-1.5 text-xs text-ink-soft">
          {progress.next
            ? `${formatInteger(progress.pointsToNext)} نقطة للوصول إلى «${progress.next.nameAr}»`
            : 'بلغتَ أعلى مستوى في الديوان.'}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Dialog.Root>
          <Dialog.Trigger className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-accent">
            المستوى التالي
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
              <path
                d="M10 3.5 5.5 8l4.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
            <Dialog.Content
              dir="rtl"
              className="fixed start-1/2 top-1/2 z-50 max-h-[85dvh] w-[min(26rem,calc(100vw-2rem))] translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-(--radius-sheet) border border-line bg-surface p-5 shadow-xl"
            >
              <Dialog.Title className="font-verse text-2xl font-bold">مستويات السجال</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-ink-soft">
                ترتقي بنقاط التصنيف التي تكسبها في السجال المُصنّف.
              </Dialog.Description>
              <ol className="mt-4 space-y-2">
                {RANK_TIERS.map((tier, index) => {
                  const state =
                    index === currentIndex ? 'current' : index < currentIndex ? 'passed' : 'ahead';
                  return (
                    <li
                      key={tier.id}
                      aria-current={state === 'current' ? 'true' : undefined}
                      className={`flex items-center gap-3 rounded-(--radius-control) border-[1.5px] p-3 ${
                        state === 'current' ? 'border-ink bg-selected' : 'border-line bg-surface'
                      } ${state === 'ahead' ? 'opacity-80' : ''}`}
                    >
                      <RankBadge rating={tier.minRating} iconOnly size="lg" />
                      <div className="min-w-0 flex-1">
                        <p className="font-verse text-xl font-bold leading-tight">{tier.nameAr}</p>
                        <p className="text-xs text-ink-soft tabular-nums">
                          {rangeLabel(tier.minRating, tier.maxRating)} نقطة
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium text-ink-soft tabular-nums">
                        {state === 'current'
                          ? 'مستواك'
                          : state === 'passed'
                            ? 'تجاوزته ✓'
                            : `بعد ${formatInteger(tier.minRating - rating)} نقطة`}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <Dialog.Close className="mt-4 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-(--radius-control) border border-line bg-surface text-sm font-medium text-ink hover:border-ink-soft">
                إغلاق
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        {actions}
      </div>
    </section>
  );
}
