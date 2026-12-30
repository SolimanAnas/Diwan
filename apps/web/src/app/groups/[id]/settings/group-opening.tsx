'use client';

import { useState, useTransition } from 'react';
import { groupOpeningAction, type OpeningStep } from '@/app/actions/groups';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';
import { formatCount } from '@/lib/format';

const HOURS = { one: 'ساعة واحدة', two: 'ساعتين', few: 'ساعات', many: 'ساعة', other: 'ساعة' };

/**
 * Opening a private group: the founder announces it, the members have a day, then the founder
 * confirms. What was posted before stays with the members of that time.
 */
export function GroupOpening({
  groupId,
  opensFrom,
  hoursLeft,
}: {
  groupId: string;
  /** When the group may open (ISO), or null when nothing is announced. */
  opensFrom: string | null;
  hoursLeft: number;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(step: OpeningStep) {
    startTransition(async () => {
      const result = await groupOpeningAction(groupId, step);
      setError(result.ok ? null : result.message);
    });
  }

  return (
    <section
      aria-labelledby="group-opening-heading"
      className="rounded-3xl border border-line/80 bg-surface p-4 sm:p-5"
      data-testid="group-opening"
    >
      <h2 id="group-opening-heading" className="text-base font-bold">
        فتح المجموعة للجميع
      </h2>
      <p className="mt-1 text-sm leading-6 text-ink-soft">
        {opensFrom === null
          ? 'المجموعة خاصة الآن. نُعلم أعضاءها أولًا، ثم تستطيع فتحها بعد يوم. ما نُشر فيها قبل الفتح يبقى لأعضائها الحاليين وحدهم، وتصير قائمة أعضائها ظاهرة للجميع.'
          : hoursLeft > 0
            ? `أعلمنا الأعضاء. تستطيع فتح المجموعة بعد ${formatCount(hoursLeft, HOURS)}.`
            : 'انتهت مهلة الأعضاء. حين تفتحها يقرأ الجميع منشوراتها الجديدة وحدها، ويدخلها من كان قد طلب الانضمام.'}
      </p>
      {error ? (
        <div className="mt-3">
          <FormMessage tone="error">{error}</FormMessage>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {opensFrom === null ? (
          <Button variant="secondary" disabled={pending} onClick={() => run('announce')}>
            أعلن فتح المجموعة
          </Button>
        ) : (
          <>
            {hoursLeft === 0 ? (
              <Button disabled={pending} onClick={() => run('complete')}>
                افتح المجموعة الآن
              </Button>
            ) : null}
            <Button variant="secondary" disabled={pending} onClick={() => run('cancel')}>
              تراجع عن الفتح
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
