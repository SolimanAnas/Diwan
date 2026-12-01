'use client';

import { useActionState } from 'react';
import { joinDuelAction, type JoinState } from '@/app/actions/duels';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';
import { submitKeepingInput } from '@/lib/forms';

export function JoinForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinDuelAction, {});
  return (
    <form onSubmit={submitKeepingInput(action)} className="space-y-4">
      <input type="hidden" name="code" value={code} />
      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'ننضم…' : 'انضم وابدأ'}
      </Button>
    </form>
  );
}
