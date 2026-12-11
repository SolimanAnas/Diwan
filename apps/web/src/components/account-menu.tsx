'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { Avatar } from '@/components/avatar';
import { AvatarFrame } from '@/components/avatar-frame';
import type { FrameKey } from '@/lib/frames';
import { authClient } from '@/lib/auth-client';
import { clearOfflinePages } from '@/lib/offline-pages';

const item =
  'flex min-h-11 cursor-pointer select-none items-center rounded-lg px-3 text-base text-ink outline-none ' +
  'data-[highlighted]:bg-paper data-[disabled]:opacity-50';

export function AccountMenu({
  displayName,
  handle,
  avatarUrl = null,
  frameKey = null,
  canModerate = false,
}: {
  displayName: string;
  handle: string;
  avatarUrl?: string | null;
  /** The frame the reader wears, drawn around the picture. */
  frameKey?: FrameKey | null;
  canModerate?: boolean;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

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
        // The reader's picture, in their frame if they wear one (no name: the picture is enough).
        className="grid min-h-11 min-w-11 place-items-center rounded-full transition-opacity duration-150 hover:opacity-85 [--avatar-size:1.625rem]"
        aria-label={`حساب ${displayName}`}
        title={displayName}
        data-testid="account-avatar"
      >
        {frameKey ? (
          <AvatarFrame frame={frameKey} avatarPx={26} reserve>
            <Avatar displayName={displayName} avatarUrl={avatarUrl} sizeClass="size-6.5 text-sm" />
          </AvatarFrame>
        ) : (
          <Avatar
            displayName={displayName}
            avatarUrl={avatarUrl}
            sizeClass="size-9 text-base"
            className="ring-2 ring-line"
          />
        )}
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
