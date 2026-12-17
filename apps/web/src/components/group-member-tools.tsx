'use client';

import { useRouter } from 'next/navigation';
import { Dialog, DropdownMenu } from 'radix-ui';
import { useState, useTransition } from 'react';
import { removeMemberAction, setMemberRoleAction, unbanMemberAction } from '@/app/actions/groups';
import type { GroupRole } from '@/lib/group-rules';
import { Button } from './ui/button';

const menuItem =
  'flex min-h-11 cursor-pointer select-none items-center rounded-lg px-3 text-base text-ink outline-none data-[highlighted]:bg-paper';

function roleAction(role: GroupRole, feminine: boolean): string {
  if (role === 'admin') return feminine ? 'اجعلها مشرفة' : 'اجعله مشرفًا';
  if (role === 'moderator') return feminine ? 'اجعلها منسّقة' : 'اجعله منسّقًا';
  return 'اسحب الصلاحية';
}

type Confirming = 'remove' | 'ban' | null;

/**
 * The «⋯» menu beside a member for those who run the group: change their role (as far as the
 * viewer may), take them out, or ban them. Taking out and banning ask first.
 */
export function GroupMemberMenu({
  groupId,
  member,
  roles,
}: {
  groupId: string;
  member: { userId: string; displayName: string; feminine: boolean };
  /** The roles the viewer may give this member. */
  roles: GroupRole[];
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { feminine } = member;

  function run(step: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    startTransition(async () => {
      const result = await step();
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(null);
      setConfirming(null);
      router.refresh();
    });
  }

  return (
    <>
      <DropdownMenu.Root dir="rtl">
        <DropdownMenu.Trigger
          className="grid size-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink disabled:opacity-50 data-[state=open]:bg-ink/5"
          aria-label={`إدارة ${member.displayName}`}
          disabled={pending}
          data-testid="group-member-menu"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="currentColor">
            <circle cx="6" cy="12" r="1.4" />
            <circle cx="12" cy="12" r="1.4" />
            <circle cx="18" cy="12" r="1.4" />
          </svg>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            className="z-40 min-w-52 rounded-(--radius-sheet) border border-line bg-surface p-1.5 shadow-lg shadow-ink/10"
          >
            {roles.map((role) => (
              <DropdownMenu.Item
                key={role}
                className={menuItem}
                onSelect={() => run(() => setMemberRoleAction(groupId, member.userId, role))}
              >
                {roleAction(role, feminine)}
              </DropdownMenu.Item>
            ))}
            {roles.length > 0 ? (
              <DropdownMenu.Separator className="my-1 border-t border-line" />
            ) : null}
            <DropdownMenu.Item className={menuItem} onSelect={() => setConfirming('remove')}>
              أخرج من المجموعة
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={`${menuItem} text-rubric`}
              onSelect={() => setConfirming('ban')}
            >
              احظر من المجموعة
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      {message && !confirming ? (
        <span role="status" className="sr-only">
          {message}
        </span>
      ) : null}

      <Dialog.Root open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
          <Dialog.Content
            dir="rtl"
            className="fixed start-1/2 top-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] translate-x-1/2 -translate-y-1/2 rounded-(--radius-sheet) border border-line bg-surface p-5 shadow-xl"
            data-testid="group-member-confirm"
          >
            <Dialog.Title className="font-verse text-xl font-bold">
              {confirming === 'ban' ? 'احظر' : 'أخرج'} <bdi>{member.displayName}</bdi> من المجموعة؟
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm text-ink-soft">
              {confirming === 'ban'
                ? feminine
                  ? 'لن تستطيع الانضمام من جديد حتى يُرفع الحظر. تبقى منشوراتها في المجلس.'
                  : 'لن يستطيع الانضمام من جديد حتى يُرفع الحظر. تبقى منشوراته في المجلس.'
                : feminine
                  ? 'تستطيع الانضمام من جديد متى شاءت، وتبقى منشوراتها في المجلس.'
                  : 'يستطيع الانضمام من جديد متى شاء، وتبقى منشوراته في المجلس.'}
            </Dialog.Description>
            {message ? (
              <p role="status" className="mt-3 text-sm text-danger">
                {message}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                type="button"
                variant={confirming === 'ban' ? 'danger' : 'primary'}
                disabled={pending}
                onClick={() =>
                  run(() => removeMemberAction(groupId, member.userId, confirming === 'ban'))
                }
              >
                {confirming === 'ban' ? 'احظر' : 'أخرج'}
              </Button>
              <Dialog.Close asChild>
                <Button variant="secondary" type="button">
                  تراجع
                </Button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** Lift a ban from the list of banned readers. */
export function UnbanButton({ groupId, userId }: { groupId: string; userId: string }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <Button
        type="button"
        variant="secondary"
        className="min-h-9 px-3 text-sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await unbanMemberAction(groupId, userId);
            if (!result.ok) setMessage(result.message);
            else router.refresh();
          })
        }
      >
        ارفع الحظر
      </Button>
      {message ? (
        <span role="status" className="text-xs text-danger">
          {message}
        </span>
      ) : null}
    </span>
  );
}
