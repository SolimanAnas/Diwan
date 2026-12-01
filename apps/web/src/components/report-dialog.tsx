'use client';

import { Dialog } from 'radix-ui';
import { useActionState, useState } from 'react';
import { submitCorpusReport, type ReportState } from '@/app/actions/reports';
import { submitKeepingInput } from '@/lib/forms';
import { CORPUS_REPORT_REASONS, type CorpusReportReason } from '@/lib/report-rules';
import { Button } from './ui/button';
import { FormMessage, TextAreaField, TextField } from './ui/field';

interface ReportDialogProps {
  target: { type: 'verse' | 'poem'; id: string };
  triggerClassName: string;
}

export function ReportDialog({ target, triggerClassName }: ReportDialogProps) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // A fresh form every time the dialog opens.
        if (next) setFormKey((key) => key + 1);
      }}
    >
      <Dialog.Trigger className={triggerClassName}>بلّغ عن خطأ</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Dialog.Content
          dir="rtl"
          className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-(--radius-sheet) border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:inset-x-auto sm:start-1/2 sm:top-1/2 sm:bottom-auto sm:w-[34rem] sm:-translate-y-1/2 sm:translate-x-1/2 sm:rounded-(--radius-sheet)"
        >
          <Dialog.Title className="font-verse text-2xl font-bold">بلّغ عن خطأ</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-ink-soft">
            يراجع المحرّرون كل بلاغ على المصادر. اذكر مرجعك إن كان لديك، فهو أسرع طريق إلى التصحيح.
          </Dialog.Description>
          <ReportForm key={formKey} target={target} onClose={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ReportForm({
  target,
  onClose,
}: {
  target: ReportDialogProps['target'];
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ReportState, FormData>(submitCorpusReport, {
    status: 'idle',
  });
  const [reason, setReason] = useState<CorpusReportReason | null>(null);

  if (state.status === 'sent' || state.status === 'duplicate') {
    return (
      <div className="mt-6 space-y-5">
        <FormMessage tone="success">
          {state.status === 'sent'
            ? 'وصل بلاغك. سيراجعه المحرّرون على المصادر، ونصحّح السجل إن ثبت الخطأ.'
            : 'سبق أن أرسلت هذا البلاغ، وهو قيد المراجعة.'}
        </FormMessage>
        <Button variant="secondary" onClick={onClose}>
          إغلاق
        </Button>
      </div>
    );
  }

  const asksForCorrection =
    reason === 'wrong_text' || reason === 'wrong_metadata' || reason === 'wrong_attribution';

  return (
    <form onSubmit={submitKeepingInput(action)} className="mt-6 space-y-5" noValidate>
      <input type="hidden" name="targetType" value={target.type} />
      <input type="hidden" name="targetId" value={target.id} />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">سبب البلاغ</legend>
        {CORPUS_REPORT_REASONS.map((option) => (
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
              className="mt-1.5 accent-current"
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

      {asksForCorrection ? (
        <TextAreaField
          label="الصواب في رأيك"
          name="suggestedCorrection"
          rows={3}
          maxLength={1000}
          hint="مثلًا: اللفظ الصحيح للبيت، أو اسم الشاعر، أو البحر."
          error={state.fieldErrors?.suggestedCorrection}
        />
      ) : null}

      <TextAreaField
        label={reason === 'other' ? 'التفاصيل' : 'التفاصيل (اختياري)'}
        name="details"
        rows={3}
        maxLength={2000}
        error={state.fieldErrors?.details}
      />

      <TextField
        label="رابط المرجع (اختياري)"
        name="referenceUrl"
        type="url"
        dir="ltr"
        inputMode="url"
        placeholder="https://"
        className="text-start"
        error={state.fieldErrors?.referenceUrl}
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
