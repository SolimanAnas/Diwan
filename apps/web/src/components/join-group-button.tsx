'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { setMembershipAction } from '@/app/actions/groups';
import { useHydrated } from '@/lib/use-hydrated';
import { buttonClass } from './ui/button';

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-4.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

/**
 * Join or leave a group. Joining is one tap; leaving asks first, because a stray tap
 * on «أنت عضو» should not drop someone out of a circle. The founder cannot leave, so
 * no button is shown for them.
 *
 * `compact` is the directory's small pill: it only joins, and once joined it reads
 * «انضممت» until the list refreshes into its member badge.
 */
export function JoinGroupButton({
  groupId,
  groupName,
  initiallyMember,
  compact = false,
  privateGroup = false,
}: {
  groupId: string;
  groupName: string;
  initiallyMember: boolean;
  compact?: boolean;
  /** Leaving a private group means asking again to come back, so the prompt says so. */
  privateGroup?: boolean;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [member, setMember] = useState(initiallyMember);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function setMembership(next: boolean) {
    startTransition(async () => {
      const result = await setMembershipAction(groupId, next);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(null);
      setConfirming(false);
      setMember(next);
      router.refresh();
    });
  }

  const status = message ? (
    <span role="status" className="text-sm text-danger">
      {message}
    </span>
  ) : null;

  if (compact) {
    return (
      <span className="relative z-10 inline-flex flex-col items-end gap-1">
        {member ? (
          <span className="inline-flex min-h-8 items-center gap-1 rounded-full bg-selected px-3 text-sm font-medium text-ink">
            <CheckIcon />
            انضممت
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setMembership(true)}
            disabled={!hydrated || pending}
            aria-label={`انضم إلى «${groupName}»`}
            className={buttonClass('primary', 'min-h-8 rounded-full px-4 text-sm')}
          >
            انضم
          </button>
        )}
        {status}
      </span>
    );
  }

  if (member && confirming) {
    return (
      <div
        role="group"
        aria-label="تأكيد المغادرة"
        className="flex w-full flex-wrap items-center gap-2 rounded-2xl border border-line bg-paper/70 p-2 ps-3"
      >
        <p className="min-w-0 flex-1 basis-40 text-sm">
          تغادر «<bdi>{groupName}</bdi>»؟{' '}
          {privateGroup
            ? 'المجموعة خاصة، فلتعود تحتاج إلى قبول مشرفيها أو دعوة منهم.'
            : 'يمكنك العودة متى شئت.'}
        </p>
        <span className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMembership(false)}
            disabled={pending}
            className={buttonClass('danger', 'min-h-10 px-4 text-sm')}
          >
            غادر المجموعة
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={pending}
            className={buttonClass('quiet', 'min-h-10 text-sm')}
          >
            ابقَ
          </button>
        </span>
        {status}
      </div>
    );
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      {member ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={!hydrated || pending}
          className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
        >
          <CheckIcon />
          أنت عضو
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setMembership(true)}
          disabled={!hydrated || pending}
          className={buttonClass('primary', 'min-h-10 px-5 text-sm')}
        >
          انضم إلى المجموعة
        </button>
      )}
      {status}
    </span>
  );
}
