'use client';

import { useState, useTransition } from 'react';
import { declineDuelInviteAction } from '@/app/actions/duels';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/field';

/** The challenged reader turns the duel down (it is cancelled for both). */
export function DeclineButton({ duelId }: { duelId: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <Button
        type="button"
        variant="quiet"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await declineDuelInviteAction(duelId);
            if (result) setMessage(result.message);
          })
        }
      >
        اعتذر عن التحدي
      </Button>
      {message ? <FormMessage tone="error">{message}</FormMessage> : null}
    </>
  );
}
