'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { wearFrame } from '@/app/actions/frames';
import { buttonClass } from '@/components/ui/button';
import { refreshViewer } from '@/lib/use-viewer';

export function WearButton({
  frameKey,
  worn,
  feminine = false,
}: {
  frameKey: string;
  worn: boolean;
  /** Address a woman: «ارتديه» / «اخلعيه». */
  feminine?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={worn}
      onClick={() =>
        startTransition(async () => {
          const result = await wearFrame(worn ? null : frameKey);
          if (result.ok) {
            refreshViewer();
            router.refresh();
          }
        })
      }
      className={buttonClass(worn ? 'secondary' : 'primary', 'min-h-9 px-3.5 text-sm')}
    >
      {worn ? (feminine ? 'اخلعيه' : 'اخلعه') : feminine ? 'ارتديه' : 'ارتدِه'}
    </button>
  );
}
