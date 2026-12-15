'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { setMute } from '@/app/actions/social';
import { Button } from '@/components/ui/button';
import type { MutedAccount } from '@/lib/posts';

/** The readers this reader muted, each with a way to unmute. */
export function MutedAccounts({ initial }: { initial: MutedAccount[] }) {
  const [accounts, setAccounts] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function unmute(account: MutedAccount) {
    setError(null);
    startTransition(async () => {
      const result = await setMute(account.userId, false);
      if (result) {
        setAccounts((current) => current.filter((item) => item.userId !== account.userId));
      } else {
        setError('تعذّر إلغاء الكتم. أعد المحاولة.');
      }
    });
  }

  if (accounts.length === 0) {
    return (
      <p className="text-sm text-ink-soft">
        لم تكتم أحدًا. تستطيع كتم حساب من قائمة منشوراته أو من ملفه.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">
        لا تظهر منشوراتهم في المجلس ولا تصلك إشعاراتهم، ولا يعلمون بذلك.
      </p>
      <ul className="divide-y divide-line rounded-(--radius-control) border border-line bg-surface">
        {accounts.map((account) => (
          <li key={account.userId} className="flex items-center justify-between gap-3 px-3 py-2">
            <Link href={`/u/${account.handle}`} className="min-w-0 wrap-anywhere hover:underline">
              <span className="font-semibold">{account.displayName}</span>{' '}
              <bdi className="text-sm text-ink-soft" dir="ltr">
                @{account.handle}
              </bdi>
            </Link>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => unmute(account)}
            >
              ألغِ الكتم
            </Button>
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-rubric">
          {error}
        </p>
      ) : null}
    </div>
  );
}
