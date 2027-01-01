'use client';

import { useActionState } from 'react';
import { refreshLibrary, type ModerationState } from '@/app/actions/moderation';
import { Button } from '@/components/ui/button';

/** Applies takedowns made in the database now, instead of within a day, and checks the library. */
export function RefreshLibrary() {
  const [state, action, pending] = useActionState<ModerationState>(refreshLibrary, {
    status: 'idle',
  });
  return (
    <form action={action} className="mt-3 flex flex-wrap items-center gap-3">
      <Button type="submit" variant="secondary" disabled={pending}>
        حدّث المكتبة الآن
      </Button>
      {state.message ? (
        <p
          role={state.status === 'error' ? 'alert' : 'status'}
          className={`text-sm ${state.status === 'error' ? 'text-danger' : 'text-ink-soft'}`}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
