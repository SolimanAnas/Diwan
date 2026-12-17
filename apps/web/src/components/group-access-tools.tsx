'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState, useTransition } from 'react';
import {
  answerJoinRequestAction,
  declineInviteAction,
  inviteToGroupAction,
  joinWithInviteAction,
  setInviteLinkAction,
  setJoinRequestAction,
  setMembershipAction,
  type InviteState,
} from '@/app/actions/groups';
import { copyToClipboard } from '@/lib/clipboard';
import { groupInvitePath } from '@/lib/group-rules';
import { useHydrated } from '@/lib/use-hydrated';
import { Button, buttonClass } from './ui/button';

function Status({ message, tone = 'danger' }: { message: string | null; tone?: 'danger' | 'ok' }) {
  if (!message) return null;
  return (
    <span role="status" className={`text-sm ${tone === 'danger' ? 'text-danger' : 'text-success'}`}>
      {message}
    </span>
  );
}

/**
 * The header action on a private group for a reader who is not in it: accept or decline an
 * invite, ask to join, or withdraw a request that is waiting.
 */
export function PrivateGroupAccess({
  groupId,
  groupName,
  requested,
  invited,
}: {
  groupId: string;
  groupName: string;
  requested: boolean;
  invited: boolean;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(step: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    startTransition(async () => {
      const result = await step();
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(null);
      router.refresh();
    });
  }

  if (invited) {
    return (
      <div
        role="group"
        aria-label="دعوة إلى المجموعة"
        className="flex w-full flex-wrap items-center gap-2 rounded-2xl border border-line bg-paper/70 p-2 ps-3"
        data-testid="group-invite-banner"
      >
        <p className="min-w-0 flex-1 basis-40 text-sm">
          دُعيت إلى «<bdi>{groupName}</bdi>».
        </p>
        <span className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => run(() => setMembershipAction(groupId, true))}
            disabled={!hydrated || pending}
            className={buttonClass('primary', 'min-h-10 px-4 text-sm')}
          >
            اقبل الدعوة
          </button>
          <button
            type="button"
            onClick={() => run(() => declineInviteAction(groupId))}
            disabled={!hydrated || pending}
            className={buttonClass('quiet', 'min-h-10 text-sm')}
          >
            اعتذر
          </button>
        </span>
        <Status message={message} />
      </div>
    );
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      {requested ? (
        <button
          type="button"
          onClick={() => run(() => setJoinRequestAction(groupId, false))}
          disabled={!hydrated || pending}
          className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
          aria-label="طلبت الانضمام، ألغِ الطلب"
          data-testid="group-request-pending"
        >
          طلبت الانضمام · ألغِ
        </button>
      ) : (
        <button
          type="button"
          onClick={() => run(() => setJoinRequestAction(groupId, true))}
          disabled={!hydrated || pending}
          className={buttonClass('primary', 'min-h-10 px-5 text-sm')}
        >
          اطلب الانضمام
        </button>
      )}
      <Status message={message} />
    </span>
  );
}

/** Let a waiting reader in, or turn the request down. */
export function JoinRequestButtons({
  groupId,
  userId,
  displayName,
}: {
  groupId: string;
  userId: string;
  displayName: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function answer(approve: boolean) {
    startTransition(async () => {
      const result = await answerJoinRequestAction(groupId, userId, approve);
      if (!result.ok) setMessage(result.message);
      else router.refresh();
    });
  }

  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <span className="flex items-center gap-1">
        <Button
          type="button"
          className="min-h-9 px-3 text-sm"
          disabled={pending}
          onClick={() => answer(true)}
          aria-label={`اقبل ${displayName}`}
        >
          اقبل
        </Button>
        <Button
          type="button"
          variant="quiet"
          className="min-h-9 px-3 text-sm"
          disabled={pending}
          onClick={() => answer(false)}
          aria-label={`ارفض طلب ${displayName}`}
        >
          ارفض
        </Button>
      </span>
      {message ? (
        <span role="status" className="text-xs text-danger">
          {message}
        </span>
      ) : null}
    </span>
  );
}

/** Invite a reader by their handle. */
export function InviteByHandleForm({ groupId }: { groupId: string }) {
  const [state, formAction, pending] = useActionState<InviteState, FormData>(
    inviteToGroupAction.bind(null, groupId),
    {},
  );
  return (
    <form action={formAction} className="mt-3 space-y-2" data-testid="group-invite-form">
      <div className="flex gap-2">
        <label htmlFor="group-invite-handle" className="sr-only">
          معرّف القارئ
        </label>
        <input
          id="group-invite-handle"
          name="handle"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="@handle"
          maxLength={40}
          className="min-h-10 min-w-0 flex-1 rounded-full border border-line bg-paper px-4 text-sm outline-none focus-visible:border-ink-soft"
        />
        <Button type="submit" className="min-h-10 px-4 text-sm" disabled={pending}>
          ادعُ
        </Button>
      </div>
      <Status message={state.message ?? null} />
      <Status message={state.sent ?? null} tone="ok" />
    </form>
  );
}

/**
 * The private group's invite link, for its founder and admins: copy it, make a new one (the
 * old one stops working), or switch it off.
 */
export function InviteLinkPanel({
  groupId,
  initialCode,
}: {
  groupId: string;
  initialCode: string | null;
}) {
  const [code, setCode] = useState(initialCode);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const path = code ? groupInvitePath(groupId, code) : null;

  function set(on: boolean) {
    startTransition(async () => {
      const result = await setInviteLinkAction(groupId, on);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(null);
      setCopied(false);
      setCode(result.code);
    });
  }

  async function copy() {
    if (!path) return;
    const ok = await copyToClipboard(new URL(path, window.location.origin).toString());
    setCopied(ok);
    if (!ok) setMessage('تعذّر النسخ. انسخ الرابط يدويًا.');
  }

  return (
    <div className="mt-3 space-y-2" data-testid="group-invite-link">
      {path ? (
        <>
          <p
            dir="ltr"
            className="truncate rounded-2xl border border-line bg-paper px-3 py-2 text-xs text-ink-soft"
            data-testid="group-invite-url"
          >
            {path}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-9 px-3 text-sm" onClick={copy}>
              {copied ? 'نُسخ الرابط' : 'انسخ الرابط'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-9 px-3 text-sm"
              disabled={pending}
              onClick={() => set(true)}
            >
              رابط جديد
            </Button>
            <Button
              type="button"
              variant="quiet"
              className="min-h-9 px-3 text-sm"
              disabled={pending}
              onClick={() => set(false)}
            >
              أوقف الرابط
            </Button>
          </div>
        </>
      ) : (
        <Button
          type="button"
          variant="secondary"
          className="min-h-9 px-3 text-sm"
          disabled={pending}
          onClick={() => set(true)}
        >
          أنشئ رابط دعوة
        </Button>
      )}
      <Status message={message} />
    </div>
  );
}

/** Join a private group from its invite link, then open it. */
export function JoinWithInviteButton({ groupId, code }: { groupId: string; code: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        disabled={!hydrated || pending}
        className={buttonClass('primary', 'min-h-11 px-6')}
        onClick={() =>
          startTransition(async () => {
            const result = await joinWithInviteAction(groupId, code);
            if (!result.ok) {
              setMessage(result.message);
              return;
            }
            router.push(`/groups/${groupId}`);
          })
        }
      >
        انضم إلى المجموعة
      </button>
      <Status message={message} />
    </span>
  );
}
