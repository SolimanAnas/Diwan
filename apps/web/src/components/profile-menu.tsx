'use client';

import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useState, useTransition } from 'react';
import { toggleBlock } from '@/app/actions/social';
import { SocialReportDialog } from './social-report-dialog';

const item =
  'flex min-h-11 cursor-pointer select-none items-center rounded-lg px-3 text-base text-ink outline-none data-[highlighted]:bg-paper';

/** Block / unblock and report, for someone else's profile. */
export function ProfileMenu({ userId, blocked }: { userId: string; blocked: boolean }) {
  const router = useRouter();
  const [reportOpen, setReportOpen] = useState(false);
  const [, startTransition] = useTransition();

  function onToggleBlock() {
    startTransition(async () => {
      await toggleBlock(userId);
      router.refresh();
    });
  }

  return (
    <>
      <DropdownMenu.Root dir="rtl">
        <DropdownMenu.Trigger
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-(--radius-control) border border-line bg-surface text-ink-soft hover:text-ink"
          aria-label="خيارات الحساب"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
            <circle cx="6" cy="12" r="1.3" fill="currentColor" />
            <circle cx="12" cy="12" r="1.3" fill="currentColor" />
            <circle cx="18" cy="12" r="1.3" fill="currentColor" />
          </svg>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="z-40 min-w-48 rounded-(--radius-sheet) border border-line bg-surface p-1.5 shadow-lg shadow-ink/10"
          >
            <DropdownMenu.Item className={item} onSelect={onToggleBlock}>
              {blocked ? 'ألغِ الحظر' : 'احظر هذا الحساب'}
            </DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={() => setReportOpen(true)}>
              بلّغ عن الحساب
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <SocialReportDialog
        target={{ type: 'profile', id: userId }}
        open={reportOpen}
        onOpenChange={setReportOpen}
      />
    </>
  );
}
