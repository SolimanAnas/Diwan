'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { setGroupMutedAction, setGroupPostAlertsAction } from '@/app/actions/groups';
import { announcePostChange } from '@/lib/post-changes';

const iconButton =
  'inline-flex size-10 items-center justify-center rounded-full border border-line text-ink-soft transition-colors duration-150 hover:bg-ink/5 hover:text-ink disabled:opacity-50 aria-pressed:border-action/40 aria-pressed:bg-action/10 aria-pressed:text-action motion-safe:active:scale-95';

const iconProps = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  className: 'size-5',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function BellIcon({ on }: { on: boolean }) {
  return (
    <svg {...iconProps}>
      <path
        d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z"
        fill={on ? 'currentColor' : 'none'}
        fillOpacity={on ? 0.15 : 0}
      />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
      {on ? <path d="M3.5 8.5a8.5 8.5 0 0 1 2-4M20.5 8.5a8.5 8.5 0 0 0-2-4" /> : null}
    </svg>
  );
}

function MuteIcon({ on }: { on: boolean }) {
  return (
    <svg {...iconProps}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5Z" />
      {on ? <path d="m16 9.5 5 5M21 9.5l-5 5" /> : <path d="M16 9a4.5 4.5 0 0 1 0 6" />}
    </svg>
  );
}

/**
 * How a reader follows a group: members can ask for an alert on every new post (off until
 * they turn it on), and any reader can mute the group so its posts stay out of their مجلس.
 * Turning alerts on unmutes the group, and muting turns alerts off, as the server does.
 */
export function GroupFeedControls({
  groupId,
  groupName,
  member,
  initialAlerts,
  initialMuted,
}: {
  groupId: string;
  groupName: string;
  member: boolean;
  initialAlerts: boolean;
  initialMuted: boolean;
}) {
  const router = useRouter();
  const [alerts, setAlerts] = useState(initialAlerts);
  const [muted, setMuted] = useState(initialMuted);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggleAlerts() {
    const next = !alerts;
    startTransition(async () => {
      const result = await setGroupPostAlertsAction(groupId, next);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setAlerts(next);
      if (next) setMuted(false);
      setMessage(
        next
          ? 'سيصلك تنبيه بكل منشور جديد في المجموعة.'
          : 'أوقفت تنبيهات المنشورات الجديدة في المجموعة.',
      );
      router.refresh();
    });
  }

  function toggleMute() {
    const next = !muted;
    startTransition(async () => {
      const result = await setGroupMutedAction(groupId, next);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMuted(next);
      if (next) {
        setAlerts(false);
        announcePostChange({ type: 'group-hidden', groupId });
      }
      setMessage(
        next
          ? 'كتمت المجموعة، فلن تظهر منشوراتها في مجلسك. تبقى هنا في صفحتها.'
          : 'ألغيت كتم المجموعة، فتعود منشوراتها إلى مجلسك.',
      );
      router.refresh();
    });
  }

  const alertsLabel = alerts
    ? `أوقف تنبيهات المنشورات في ${groupName}`
    : `نبّهني بكل منشور جديد في ${groupName}`;
  const muteLabel = muted ? `ألغِ كتم ${groupName}` : `اكتم ${groupName} في المجلس`;

  return (
    <>
      {member ? (
        <button
          type="button"
          className={iconButton}
          aria-pressed={alerts}
          aria-label={alertsLabel}
          title={alertsLabel}
          disabled={pending}
          onClick={toggleAlerts}
          data-testid="group-alerts-toggle"
        >
          <BellIcon on={alerts} />
        </button>
      ) : null}
      <button
        type="button"
        className={iconButton}
        aria-pressed={muted}
        aria-label={muteLabel}
        title={muteLabel}
        disabled={pending}
        onClick={toggleMute}
        data-testid="group-mute-toggle"
      >
        <MuteIcon on={muted} />
      </button>
      {message ? (
        <p role="status" className="w-full text-sm text-ink-soft" data-testid="group-feed-status">
          {message}
        </p>
      ) : null}
    </>
  );
}
