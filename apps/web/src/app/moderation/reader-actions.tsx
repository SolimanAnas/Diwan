'use client';

import { useActionState, useId } from 'react';
import { moderateReader, type ModerationState } from '@/app/actions/moderation';
import { buttonClass } from '@/components/ui/button';
import { submitKeepingInput } from '@/lib/forms';
import { SUSPENSION_DAYS, SUSPENSION_LABELS } from '@/lib/suspension-rules';
import { useHydrated } from '@/lib/use-hydrated';

interface ReaderActionsProps {
  userId: string;
  reportId: string;
  /** Until when this reader is already suspended (ISO), if they are. */
  suspendedUntil: string | null;
}

/** Warn or suspend the reader behind a report. The reason is sent to them. */
export function ReaderActions({ userId, reportId, suspendedUntil }: ReaderActionsProps) {
  const [state, action, pending] = useActionState<ModerationState, FormData>(moderateReader, {
    status: 'idle',
  });
  const noteId = useId();
  const daysId = useId();
  const hydrated = useHydrated();
  const disabled = !hydrated || pending;

  return (
    <form
      method="post"
      onSubmit={submitKeepingInput(action)}
      className="mt-4 space-y-3 rounded-(--radius-control) border border-line p-4"
      data-testid="reader-actions"
    >
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="reportId" value={reportId} />
      <p className="text-sm font-semibold">إجراء بحق القارئ</p>
      {suspendedUntil ? (
        <p className="text-sm text-ink-soft" data-testid="suspended-note">
          نشره موقوف حتى{' '}
          {new Intl.DateTimeFormat('ar', { dateStyle: 'long' }).format(new Date(suspendedUntil))}.
        </p>
      ) : null}
      <label htmlFor={noteId} className="block text-sm text-ink-soft">
        السبب (يصل إلى القارئ في إشعاره)
      </label>
      <textarea
        id={noteId}
        name="note"
        rows={2}
        maxLength={1000}
        className="block w-full rounded-(--radius-control) border border-line bg-surface px-3 py-2 text-sm"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          name="intent"
          value="warn"
          disabled={disabled}
          className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
        >
          أنذر
        </button>
        <label htmlFor={daysId} className="text-sm text-ink-soft">
          مدة الإيقاف
        </label>
        <select
          id={daysId}
          name="days"
          defaultValue="3"
          className="min-h-10 rounded-(--radius-control) border border-line bg-surface px-2 text-sm"
        >
          {SUSPENSION_DAYS.map((d) => (
            <option key={d} value={d}>
              {SUSPENSION_LABELS[d]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          name="intent"
          value="suspend"
          disabled={disabled}
          className={buttonClass('danger', 'min-h-10 px-4 text-sm')}
        >
          أوقف النشر
        </button>
        {suspendedUntil ? (
          <button
            type="submit"
            name="intent"
            value="unsuspend"
            disabled={disabled}
            className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
          >
            ارفع الإيقاف
          </button>
        ) : null}
      </div>
      {state.status === 'error' ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {state.message}
        </p>
      ) : null}
      {state.status === 'done' ? (
        <p role="status" className="text-sm font-medium text-ink-soft">
          تم، وأُرسل الإشعار إلى القارئ.
        </p>
      ) : null}
    </form>
  );
}
