'use client';

import { useState, useTransition } from 'react';
import { toggleFollow } from '@/app/actions/social';
import { buttonClass } from './ui/button';

export function FollowButton({
  userId,
  initiallyFollowing,
  feminine = false,
}: {
  userId: string;
  initiallyFollowing: boolean;
  /** The followed reader is a woman: «تتابعها». */
  feminine?: boolean;
}) {
  const [following, setFollowing] = useState(initiallyFollowing);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    startTransition(async () => {
      const result = await toggleFollow(userId);
      if (!result) {
        setMessage('تعذّر تنفيذ الطلب.');
        return;
      }
      setFollowing(result.following);
      setMessage(result.message ?? null);
    });
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-pressed={following}
        className={buttonClass(following ? 'secondary' : 'primary')}
      >
        {following ? (feminine ? 'تتابعها' : 'تتابعه') : 'تابِع'}
      </button>
      {message ? (
        <span role="status" className="text-sm text-danger">
          {message}
        </span>
      ) : null}
    </span>
  );
}
