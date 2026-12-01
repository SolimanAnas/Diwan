'use client';

import { useActionState, useId } from 'react';
import { updateReport, updateTakedown, type ModerationState } from '@/app/actions/moderation';
import { buttonClass } from '@/components/ui/button';
import { submitKeepingInput } from '@/lib/forms';
import { useHydrated } from '@/lib/use-hydrated';

interface ReviewActionsProps {
  kind: 'report' | 'takedown';
  id: string;
  status: string;
  /** For reports about a post: its current moderation state, to offer hide/remove/restore. */
  postState?: 'visible' | 'hidden' | 'removed';
}

/** Status changes for one queue item. Closing an item needs a note. */
export function ReviewActions({ kind, id, status, postState }: ReviewActionsProps) {
  const [state, action, pending] = useActionState<ModerationState, FormData>(
    kind === 'report' ? updateReport : updateTakedown,
    { status: 'idle' },
  );
  const noteId = useId();
  const hydrated = useHydrated();
  const close = kind === 'report' ? ['resolved', 'حُلّ'] : ['actioned', 'حُجب النص'];
  const reject = kind === 'report' ? ['dismissed', 'لا خطأ'] : ['rejected', 'رُفض الطلب'];

  return (
    <form method="post" onSubmit={submitKeepingInput(action)} className="mt-4 space-y-3">
      <input type="hidden" name="id" value={id} />
      <label htmlFor={noteId} className="block text-sm text-ink-soft">
        ملاحظة المراجعة (مطلوبة للإغلاق)
      </label>
      <textarea
        id={noteId}
        name="note"
        rows={2}
        maxLength={1000}
        className="block w-full rounded-(--radius-control) border border-line bg-surface px-3 py-2 text-sm"
      />
      <div className="flex flex-wrap gap-2">
        {status !== 'reviewing' ? (
          <button
            type="submit"
            name="intent"
            value="reviewing"
            disabled={!hydrated || pending}
            className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
          >
            قيد المراجعة
          </button>
        ) : null}
        {postState === 'visible' ? (
          <>
            <button
              type="submit"
              name="intent"
              value="hide_post"
              disabled={!hydrated || pending}
              className={buttonClass('danger', 'min-h-10 px-4 text-sm')}
            >
              أخفِ المنشور
            </button>
            <button
              type="submit"
              name="intent"
              value="remove_post"
              disabled={!hydrated || pending}
              className={buttonClass('danger', 'min-h-10 px-4 text-sm')}
            >
              أزِل المنشور
            </button>
          </>
        ) : postState ? (
          <button
            type="submit"
            name="intent"
            value="restore_post"
            disabled={!hydrated || pending}
            className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
          >
            أعِد إظهار المنشور
          </button>
        ) : null}
        <button
          type="submit"
          name="intent"
          value={close[0]}
          disabled={!hydrated || pending}
          className={buttonClass('primary', 'min-h-10 px-4 text-sm')}
        >
          {close[1]}
        </button>
        <button
          type="submit"
          name="intent"
          value={reject[0]}
          disabled={!hydrated || pending}
          className={buttonClass('secondary', 'min-h-10 px-4 text-sm')}
        >
          {reject[1]}
        </button>
      </div>
      {state.status === 'error' ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
