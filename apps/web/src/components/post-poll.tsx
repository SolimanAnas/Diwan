'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { votePollAction } from '@/app/actions/polls';
import { formatInteger, formatRelativeTime } from '@/lib/format';
import type { PollView } from '@/lib/poll-rules';

/**
 * A poll on a post. Choosing an option is the vote (final). Once the reader has voted, the
 * author is looking, or voting has closed, each option shows its share of the votes.
 */
export function PostPoll({
  postId,
  poll: initial,
  signedIn,
}: {
  postId: string;
  poll: PollView;
  signedIn: boolean;
}) {
  const [poll, setPoll] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const showResults = poll.total !== null;
  const canVote = signedIn && !poll.closed && poll.myOptionId === null;

  function vote(optionId: string) {
    setMessage(null);
    start(async () => {
      const result = await votePollAction(postId, optionId);
      if (result.ok) setPoll(result.poll);
      else setMessage(result.message);
    });
  }

  return (
    <div className="mt-3 max-w-[62ch]" data-testid="poll">
      <ul className="space-y-2">
        {poll.options.map((option) => {
          const mine = poll.myOptionId === option.id;
          const share =
            showResults && poll.total ? Math.round(((option.votes ?? 0) / poll.total) * 100) : 0;
          const body = (
            <>
              {showResults ? (
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 start-0 rounded-(--radius-control) ${
                    mine ? 'bg-action/15' : 'bg-line/50'
                  }`}
                  style={{ width: `${share}%` }}
                />
              ) : null}
              <span className="relative flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`size-3 shrink-0 rounded-full border-2 ${
                    mine ? 'border-action bg-action' : 'border-ink-soft'
                  }`}
                />
                <span className="min-w-0 flex-1 text-start">{option.label}</span>
                {showResults ? (
                  <span className="shrink-0 text-sm tabular-nums text-ink-soft">
                    {formatInteger(share)}٪
                    <span className="sr-only"> ({formatInteger(option.votes ?? 0)} صوتًا)</span>
                  </span>
                ) : null}
              </span>
            </>
          );
          const face =
            'relative block w-full overflow-hidden rounded-(--radius-control) border px-3 py-2.5 ' +
            (mine ? 'border-action font-semibold' : 'border-line');
          return (
            <li key={option.id}>
              {canVote ? (
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`صوّت: ${option.label}`}
                  onClick={() => vote(option.id)}
                  className={`${face} cursor-pointer bg-surface transition-colors hover:border-ink-soft disabled:opacity-60`}
                >
                  {body}
                </button>
              ) : (
                <div className={`${face} bg-surface`} aria-current={mine ? 'true' : undefined}>
                  {body}
                  {mine ? <span className="sr-only"> (صوتك)</span> : null}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-ink-soft" data-testid="poll-footer">
        {showResults ? `${formatInteger(poll.total ?? 0)} صوتًا` : 'صوّت لترى النتيجة'}
        {poll.closed
          ? ' · أُغلق التصويت'
          : poll.closesAt
            ? ` · يُغلق ${formatRelativeTime(new Date(poll.closesAt))}`
            : ''}
        {!signedIn && !poll.closed ? (
          <>
            {' · '}
            <Link href="/sign-in" className="underline underline-offset-4">
              سجّل الدخول لتصوّت
            </Link>
          </>
        ) : null}
      </p>
      {message ? (
        <p role="alert" className="mt-1 text-sm text-rubric">
          {message}
        </p>
      ) : null}
    </div>
  );
}
