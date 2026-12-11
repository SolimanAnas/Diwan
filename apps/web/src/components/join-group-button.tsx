'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { setMembershipAction } from '@/app/actions/groups';
import { useHydrated } from '@/lib/use-hydrated';
import { buttonClass } from './ui/button';

/** Join or leave a group. The founder cannot leave, so no button is shown for them. */
export function JoinGroupButton({
  groupId,
  initiallyMember,
}: {
  groupId: string;
  initiallyMember: boolean;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [member, setMember] = useState(initiallyMember);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    startTransition(async () => {
      const result = await setMembershipAction(groupId, !member);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(null);
      setMember(!member);
      router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={!hydrated || pending}
        aria-pressed={member}
        className={buttonClass(member ? 'secondary' : 'primary')}
      >
        {member ? 'أنت عضو · غادر' : 'انضم إلى المجموعة'}
      </button>
      {message ? (
        <span role="status" className="text-sm text-danger">
          {message}
        </span>
      ) : null}
    </span>
  );
}
