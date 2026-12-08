'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';
import { clearOfflinePages } from '@/lib/offline-pages';

const item =
  'flex min-h-11 cursor-pointer select-none items-center rounded-lg px-3 text-base text-ink outline-none ' +
  'data-[highlighted]:bg-paper data-[disabled]:opacity-50';

export function AccountMenu({
  displayName,
  handle,
  canModerate = false,
}: {
  displayName: string;
  handle: string;
  canModerate?: boolean;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const initial = [...displayName.trim()][0] ?? '؟';

  async function signOut() {
    setSigningOut(true);
    await authClient.signOut();
    await clearOfflinePages();
    router.replace('/');
    router.refresh();
  }

  return (
    <DropdownMenu.Root dir="rtl">
      <DropdownMenu.Trigger
        className="flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface/85 ps-1 pe-2.5 text-sm text-ink backdrop-blur-sm transition-colors duration-150 hover:border-ink-soft"
        aria-label={`حساب ${displayName}`}
      >
        <span
          aria-hidden="true"
          className="grid size-7 shrink-0 place-items-center rounded-full bg-action font-verse text-base leading-none text-on-action"
        >
          {initial}
        </span>
        <span className="max-w-24 truncate sm:max-w-36">{displayName}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-52 rounded-(--radius-sheet) border border-line/80 bg-surface/90 p-1.5 shadow-xl shadow-ink/10 backdrop-blur-xl backdrop-saturate-150"
        >
          <DropdownMenu.Item asChild className={item}>
            <Link href={`/u/${handle}`}>ملفّي</Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={item}>
            <Link href="/saved">محفوظاتي</Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={item}>
            <Link href="/settings">الإعدادات</Link>
          </DropdownMenu.Item>
          {canModerate ? (
            <DropdownMenu.Item asChild className={item}>
              <Link href="/moderation">المراجعة</Link>
            </DropdownMenu.Item>
          ) : null}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item
            className={item}
            disabled={signingOut}
            onSelect={(event) => {
              event.preventDefault();
              void signOut();
            }}
          >
            {signingOut ? 'جارٍ الخروج…' : 'الخروج'}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
