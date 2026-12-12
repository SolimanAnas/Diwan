'use client';

import { progressToNextRank, RANK_TIERS, xpLevelFor } from '@workspace/duel-engine';
import { Dialog } from 'radix-ui';
import { useEffect, useState, type ReactNode } from 'react';
import { formatInteger } from '@/lib/format';
import { RankBadge } from './rank-badge';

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
  const level = xpLevelFor(xp);
  // Fill from empty on arrival so the bar visibly grows to the reader's progress.
  const [shownXp, setShownXp] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setShownXp(level.progressPct);
    });
    return () => cancelAnimationFrame(frame);
  }, [level.progressPct]);
  const currentIndex = RANK_TIERS.findIndex((tier) => tier.id === progress.current.id);

  return (
    <section
      aria-labelledby="my-level"
      className="manuscript-frame p-3"
      data-testid="rank-level-card"
    >
      <div className="flex items-center gap-3">
        <RankBadge rating={rating} iconOnly size="md" />
        <div className="min-w-0 flex-1">
          <h2 id="my-level" className="text-xs font-medium text-ink-soft">
            مستواك في السجال
          </h2>
          <p className="font-slogan text-2xl font-bold leading-tight">{progress.current.nameAr}</p>
          <p className="text-xs text-ink-soft tabular-nums">
            {formatInteger(rating)} نقطة تصنيف · {formatInteger(xp)} XP
          </p>
        </div>
      </div>

      <div className="mt-2">
        <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
          <span className="font-medium text-ink">المستوى {formatInteger(level.level)}</span>
          <span className="text-ink-soft tabular-nums">
            {formatInteger(level.xpIntoLevel)} / {formatInteger(level.xpForLevel)} XP
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={level.progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="تقدّم نقاط الخبرة نحو المستوى التالي"
          className="h-3 w-full overflow-hidden rounded-full bg-line/70"
        >
          <div
            className="level-bar h-full rounded-full bg-gilt motion-reduce:transition-none"
            style={{
              width: `${shownXp}%`,
              minWidth: shownXp > 0 ? '0.75rem' : undefined,
              backgroundImage: 'linear-gradient(to left, #D4A62A, #F0CE6A)',
            }}
          />
        </div>
      </div>

      <div className="mt-2">
        <p className="mt-1.5 text-xs text-ink-soft">
          {progress.next
            ? `${formatInteger(progress.pointsToNext)} نقطة للوصول إلى «${progress.next.nameAr}»`
            : 'بلغتَ أعلى مستوى في الديوان.'}
        </p>
      </div>

      <div className="mt-2.5 flex flex-wrap items-stretch gap-2">
        <Dialog.Root>
          <Dialog.Trigger className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-3 text-center text-sm wrap-anywhere font-medium text-ink transition-colors hover:border-accent">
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
