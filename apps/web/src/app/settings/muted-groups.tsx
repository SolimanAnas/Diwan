'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { setGroupMutedAction } from '@/app/actions/groups';
import { Button } from '@/components/ui/button';
import type { MutedGroup } from '@/lib/group-rules';

/** The groups this reader muted, each with a way to let its posts back into the مجلس. */
export function MutedGroups({ initial }: { initial: MutedGroup[] }) {
  const [groups, setGroups] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function unmute(group: MutedGroup) {
    setError(null);
    startTransition(async () => {
      const result = await setGroupMutedAction(group.id, false);
      if (result.ok) {
        setGroups((current) => current.filter((item) => item.id !== group.id));
      } else {
        setError(result.message);
      }
    });
  }

  if (groups.length === 0) {
    return (
      <p className="text-sm text-ink-soft">
        لم تكتم مجموعة. تستطيع كتمها من صفحتها أو من قائمة أحد منشوراتها في المجلس.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">
        لا تظهر منشوراتها في مجلسك، وتبقى في صفحة كل مجموعة لمن يزورها.
      </p>
      <ul
        className="divide-y divide-line rounded-(--radius-control) border border-line bg-surface"
        data-testid="muted-groups"
      >
        {groups.map((group) => (
          <li key={group.id} className="flex items-center justify-between gap-3 px-3 py-2">
            <Link href={`/groups/${group.id}`} className="min-w-0 wrap-anywhere hover:underline">
              <span className="font-semibold">{group.name}</span>
            </Link>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => unmute(group)}
              aria-label={`ألغِ كتم ${group.name}`}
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
