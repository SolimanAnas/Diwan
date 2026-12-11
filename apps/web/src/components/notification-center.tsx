'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { markNotificationsRead } from '@/app/actions/notifications';
import { formatInteger } from '@/lib/format';
import type { NotificationReader, NotificationView } from '@/lib/notification-text';
import { refreshViewer } from '@/lib/use-viewer';
import { NotificationList } from './notification-list';
import { UiIcon } from './ui-icon';

/** The red unread count on the bell and the phone tab. */
export function UnreadCount({ unread, className = '' }: { unread: number; className?: string }) {
  if (unread <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className={`grid min-w-[1.15rem] place-items-center rounded-full bg-rubric px-1 text-[0.7rem] font-bold leading-[1.15rem] text-paper ring-2 ring-paper ${className}`}
    >
      {unread > 9 ? '+٩' : formatInteger(unread)}
    </span>
  );
}

export function notificationsLabel(unread: number): string {
  return unread > 0 ? `الإشعارات: ${formatInteger(unread)} جديدة` : 'الإشعارات';
}

type PanelState =
  | { status: 'idle' | 'loading' | 'error' }
  | { status: 'ready'; items: NotificationView[]; reader: NotificationReader };

/**
 * The notification center on wider screens: the bell opens a panel with the latest
 * notifications (like a social network's), and opening it marks them read.
 */
export function NotificationCenter({ unread }: { unread: number }) {
  // Open on the page where it was opened: navigating elsewhere closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  // Where to place the panel: it is rendered on <body>, outside the header, so it keeps
  // the page's colours (the home page's header uses light-on-image colours).
  const [anchor, setAnchor] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const panel = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<PanelState>({ status: 'idle' });
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const path = usePathname();
  const open = openOn === path;
  const close = useCallback(() => setOpenOn(null), []);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const response = await fetch('/api/notifications', { cache: 'no-store' });
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as {
        items: NotificationView[];
        reader: NotificationReader;
      };
      setState({ status: 'ready', items: data.items, reader: data.reader });
      if (data.items.some((item) => item.unread)) {
        await markNotificationsRead();
        refreshViewer();
      }
    } catch {
      setState({ status: 'error' });
    }
  }, []);

  // Close on outside clicks and Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target) && !panel.current?.contains(target)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [open, close]);

  const label = notificationsLabel(unread);
  return (
    <div ref={root} className="relative hidden sm:block">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={panelId}
        data-testid="notification-bell"
        onClick={(event) => {
          if (open) {
            close();
          } else {
            const rect = event.currentTarget.getBoundingClientRect();
            const width = Math.min(416, window.innerWidth - 16);
            setAnchor({
              top: rect.bottom + 8,
              // The panel's end (left, in Arabic) lines up with the bell, kept on screen.
              left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
            });
            setOpenOn(path);
            void load();
          }
        }}
        className={`relative grid size-10 place-items-center rounded-full transition-colors hover:bg-surface ${
          open ? 'bg-selected' : ''
        }`}
      >
        <UiIcon name={unread > 0 ? 'bell-dot' : 'bell'} size="md" />
        <UnreadCount unread={unread} className="absolute -top-0.5 -end-0.5" />
      </button>

      {open
        ? createPortal(
            <div
              ref={panel}
              id={panelId}
              dir="rtl"
              style={{ top: anchor.top, left: anchor.left }}
              role="dialog"
              aria-label="الإشعارات"
              data-testid="notification-panel"
              className="fixed z-50 flex max-h-[min(36rem,calc(100vh-6rem))] w-[min(26rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_18px_48px_-16px_color-mix(in_srgb,var(--color-ink)_45%,transparent)]"
            >
              <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
                <h2 className="text-lg font-bold">الإشعارات</h2>
                <Link
                  href="/notifications"
                  onClick={close}
                  className="text-sm font-medium text-rubric hover:underline"
                >
                  عرض الكل
                </Link>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {state.status === 'ready' ? (
                  state.items.length > 0 ? (
                    <NotificationList
                      items={state.items.slice(0, 20)}
                      reader={state.reader}
                      now={new Date()}
                      compact
                      onNavigate={close}
                    />
                  ) : null
                ) : null}
                {state.status === 'ready' && state.items.length === 0 ? (
                  <p className="px-6 py-10 text-center text-ink-soft">لا إشعارات بعد.</p>
                ) : null}
                {state.status === 'loading' || state.status === 'idle' ? (
                  <ul aria-hidden="true" className="space-y-3 p-4">
                    {[0, 1, 2].map((key) => (
                      <li key={key} className="flex items-center gap-3">
                        <span className="size-10 animate-pulse rounded-full bg-line/50" />
                        <span className="h-3 flex-1 animate-pulse rounded-full bg-line/40" />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {state.status === 'error' ? (
                  <p className="px-6 py-10 text-center text-ink-soft">
                    تعذّر تحميل الإشعارات.{' '}
                    <button
                      type="button"
                      onClick={() => void load()}
                      className="text-rubric underline"
                    >
                      أعد المحاولة
                    </button>
                  </p>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
