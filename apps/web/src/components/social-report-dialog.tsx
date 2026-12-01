'use client';

import { Dialog } from 'radix-ui';
import { useActionState, useState } from 'react';
import { submitSocialReport, type ReportState } from '@/app/actions/reports';
import { submitKeepingInput } from '@/lib/forms';
import { SOCIAL_REPORT_REASONS, type SocialReportReason } from '@/lib/report-rules';
import { Button } from './ui/button';
import { FormMessage, TextAreaField } from './ui/field';

interface SocialReportDialogProps {
  target: { type: 'post' | 'profile'; id: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Report a post or a profile. Controlled, so a menu item can open it. */
export function SocialReportDialog({ target, open, onOpenChange }: SocialReportDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Dialog.Content
          dir="rtl"
          className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-(--radius-sheet) border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:inset-x-auto sm:start-1/2 sm:top-1/2 sm:bottom-auto sm:w-[34rem] sm:translate-x-1/2 sm:-translate-y-1/2 sm:rounded-(--radius-sheet)"
        >
          <Dialog.Title className="font-verse text-2xl font-bold">
            {target.type === 'post' ? 'بلّغ عن المنشور' : 'بلّغ عن الحساب'}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-ink-soft">
            يراجع المشرفون كل بلاغ. لا يعرف صاحب المنشور من أبلغ عنه.
          </Dialog.Description>
          {open ? <ReportForm target={target} onClose={() => onOpenChange(false)} /> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ReportForm({
  target,
  onClose,
}: {
  target: SocialReportDialogProps['target'];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ReportState, FormData>(submitSocialReport, {
    status: 'idle',
  });
  const [reason, setReason] = useState<SocialReportReason | null>(null);
  const reasons = SOCIAL_REPORT_REASONS.filter(
    (option) => target.type === 'post' || option.value !== 'wrong_attribution',
  );

  if (state.status === 'sent' || state.status === 'duplicate') {
    return (
      <div className="mt-6 space-y-5">
        <FormMessage tone="success">
          {state.status === 'sent'
            ? 'وصل بلاغك، وسيراجعه المشرفون.'
            : 'سبق أن أرسلت بلاغًا عن هذا، وهو قيد المراجعة.'}
        </FormMessage>
        <Button variant="secondary" onClick={onClose}>
          إغلاق
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submitKeepingInput(action)} className="mt-6 space-y-5" noValidate>
      <input type="hidden" name="targetType" value={target.type} />
      <input type="hidden" name="targetId" value={target.id} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">سبب البلاغ</legend>
        {reasons.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer gap-3 rounded-(--radius-control) border border-line p-3 has-[:checked]:border-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus"
          >
            <input
              type="radio"
              name="reason"
              value={option.value}
              checked={reason === option.value}
              onChange={() => setReason(option.value)}
              className="mt-1.5"
            />
            <span>
              <span className="block font-medium">{option.label}</span>
              <span className="block text-sm text-ink-soft">{option.hint}</span>
            </span>
          </label>
        ))}
        {state.fieldErrors?.reason ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {state.fieldErrors.reason}
          </p>
        ) : null}
      </fieldset>
      <TextAreaField
        label={reason === 'other' ? 'التفاصيل' : 'التفاصيل (اختياري)'}
        name="details"
        rows={3}
        maxLength={2000}
        error={state.fieldErrors?.details}
      />
      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'جارٍ الإرسال…' : 'أرسل البلاغ'}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}
