'use client';

import { Dialog } from 'radix-ui';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { moderatePostDirectly } from '@/app/actions/moderation';
import { Button } from './ui/button';

export type AdminPostIntent =
  'hide_post' | 'restore_post' | 'correct_attribution' | 'withdraw_attribution_correction';

const ACTION_COPY = {
  hide_post: {
    title: 'أخفِ المنشور',
    description: 'لن يراه القرّاء. يمكنك إعادته من صفحة المراجعة.',
    label: 'سبب الإخفاء (للإدارة فقط)',
    submit: 'أخفِ المنشور',
  },
  restore_post: {
    title: 'أعِد إظهار المنشور',
    description: 'سيعود المنشور للظهور كما كان قبل إخفائه.',
    label: 'سبب الاستعادة (للإدارة فقط)',
    submit: 'أعِد إظهار المنشور',
  },
  correct_attribution: {
    title: 'أضف تصحيحًا للنسبة',
    description: 'يظهر التصحيح للقرّاء بجانب المنشور، من دون تغيير كلام صاحبه.',
    label: 'نص التصحيح (ظاهر للقرّاء)',
    submit: 'انشر التصحيح',
  },
  withdraw_attribution_correction: {
    title: 'هل تريد سحب التصحيح؟',
    description:
      'سيختفي التصحيح من المجلس. يبقى المنشور كما كتبه صاحبه، ويُحفظ الإجراء في سجلّ التدقيق.',
    label: 'سبب السحب (للإدارة فقط)',
    submit: 'أكّد السحب',
  },
} satisfies Record<
  AdminPostIntent,
  { title: string; description: string; label: string; submit: string }
>;

export function AdminPostDialog({
  postId,
  intent,
  onClose,
  initialCorrection,
  onDone,
}: {
  postId: string;
  intent: AdminPostIntent;
  onClose: () => void;
  initialCorrection?: string | null;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const copy = ACTION_COPY[intent];
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Dialog.Content
          dir="rtl"
          className="fixed start-1/2 top-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] translate-x-1/2 -translate-y-1/2 rounded-(--radius-sheet) border border-line bg-surface p-5 shadow-xl"
        >
          <Dialog.Title className="font-verse text-xl font-bold">{copy.title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-ink-soft">
            {copy.description}
          </Dialog.Description>
          <form
            className="mt-4 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (pending) return;
              const data = new FormData(event.currentTarget);
              if (!String(data.get('note') ?? '').trim()) {
                setError('أدخل ملاحظة قبل المتابعة.');
                return;
              }
              setError('');
              data.set('id', postId);
              data.set('intent', intent);
              if (intent === 'withdraw_attribution_correction') {
                data.set('shownCorrection', initialCorrection ?? '');
              }
              startTransition(async () => {
                try {
                  const result = await moderatePostDirectly(data);
                  if (result.status === 'done') {
                    onClose();
                    onDone?.();
                    router.refresh();
                  } else setError(result.message ?? 'تعذّر حفظ الإجراء.');
                } catch {
                  setError('تعذّر حفظ الإجراء.');
                }
              });
            }}
          >
            <label className="block text-sm">
              {copy.label}
              <textarea
                className="mt-1 w-full rounded-lg border border-line bg-paper p-2"
                rows={3}
                name="note"
                required
                maxLength={1000}
                disabled={pending}
                defaultValue={intent === 'correct_attribution' ? (initialCorrection ?? '') : ''}
              />
            </label>
            {error ? (
              <p role="alert" className="text-sm text-rubric">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                variant={
                  intent === 'hide_post' || intent === 'withdraw_attribution_correction'
                    ? 'danger'
                    : 'primary'
                }
                disabled={pending}
              >
                {copy.submit}
              </Button>
              <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
                إلغاء
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
