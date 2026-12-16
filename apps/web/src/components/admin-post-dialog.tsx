'use client';

import { Dialog } from 'radix-ui';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { normalizeForSearch } from '@workspace/arabic';
import {
  moderatePostContent,
  moderatePostDirectly,
  searchPostAttributionSources,
} from '@/app/actions/moderation';
import { PURGE_CONFIRMATION } from '@/lib/moderation-attribution';
import type { PostImageView } from '@/lib/posts';
import { Button } from './ui/button';

export type AdminPostIntent =
  | 'hide_post'
  | 'restore_post'
  | 'correct_attribution'
  | 'withdraw_attribution_correction'
  | 'remove_post'
  | 'redact_post'
  | 'purge_post';

/** Intents that take down or cut the post itself (moderatePostContent). */
const CONTENT_INTENTS: readonly AdminPostIntent[] = ['remove_post', 'redact_post', 'purge_post'];
const DANGER_INTENTS: readonly AdminPostIntent[] = [
  'hide_post',
  'withdraw_attribution_correction',
  ...CONTENT_INTENTS,
];

const ACTION_COPY = {
  hide_post: {
    title: 'أخفِ المنشور',
    description: 'لن يراه القرّاء. يمكنك إعادته من صفحة المراجعة.',
    label: 'سبب الإخفاء (للإدارة فقط)',
    submit: 'أخفِ المنشور',
  },
  restore_post: {
    title: 'أعِد إظهار المنشور',
    description: 'سيعود المنشور للظهور كما كان قبل إخفائه أو إزالته.',
    label: 'سبب الاستعادة (للإدارة فقط)',
    submit: 'أعِد إظهار المنشور',
  },
  correct_attribution: {
    title: 'صحّح النسبة',
    description: 'اختر المصدر الصحيح من المكتبة.',
    label: 'نص التصحيح (ظاهر للقرّاء)',
    submit: 'احفظ التصحيح',
  },
  withdraw_attribution_correction: {
    title: 'هل تريد سحب التصحيح؟',
    description:
      'سيختفي التصحيح من المجلس. يبقى المنشور كما كتبه صاحبه، ويُحفظ الإجراء في سجلّ التدقيق.',
    label: 'سبب السحب (للإدارة فقط)',
    submit: 'أكّد السحب',
  },
  remove_post: {
    title: 'أزِل المنشور',
    description:
      'لمخالفة واضحة لآداب المجلس. يختفي عن الجميع ويصل صاحبه السبب. يمكن إعادته من صفحة المراجعة.',
    label: 'السبب (يصل إلى صاحب المنشور)',
    submit: 'أزِل المنشور',
  },
  redact_post: {
    title: 'احذف جزءًا من المنشور',
    description:
      'لا تُعدَّل كلمات صاحب المنشور، بل يُحذف ما تختاره فقط. يظهر على المنشور «عدّلته إدارة ديوان»، ويصل صاحبه السبب.',
    label: 'السبب (يصل إلى صاحب المنشور)',
    submit: 'احذف المحدَّد',
  },
  purge_post: {
    title: 'احذف المنشور نهائيًا',
    description:
      'لأسباب قانونية فقط، كطلب إزالة لحقوق النشر أو محتوى مخالف للقانون. يُمحى النص والصور والتسجيل ولا يمكن التراجع. تبقى الردود في مكانها.',
    label: 'السبب القانوني (يصل إلى صاحب المنشور)',
    submit: 'احذف نهائيًا',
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
  initialSourceId,
  canLinkSource = false,
  images = [],
  canRemoveText = false,
  onDone,
}: {
  postId: string;
  intent: AdminPostIntent;
  onClose: () => void;
  initialCorrection?: string | null;
  initialSourceId?: string | null;
  canLinkSource?: boolean;
  /** redact_post: the post's pictures, each of which can be taken out. */
  images?: PostImageView[];
  /** redact_post: the post has a caption that can go while its poetry or recording stays. */
  canRemoveText?: boolean;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const copy = ACTION_COPY[intent];
  const correcting = intent === 'correct_attribution';
  const linking = correcting && canLinkSource;
  const [selectedId, setSelectedId] = useState(initialSourceId ?? '');
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Awaited<
    ReturnType<typeof searchPostAttributionSources>
  > | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  useEffect(() => {
    if (!linking) return;
    let cancelled = false;
    void searchPostAttributionSources(postId).then(
      (matches) => {
        if (!cancelled) setResults(matches);
      },
      () => {
        if (!cancelled) setSearchFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [linking, postId]);
  const tokens = normalizeForSearch(search).split(' ').filter(Boolean);
  const shown = results?.filter((match) => {
    const description = normalizeForSearch(
      [match.poet, match.title, match.sadr, match.ajuz].filter(Boolean).join(' '),
    );
    return tokens.every((token) => description.includes(token));
  });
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
          className="fixed start-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100vw-2rem))] overflow-y-auto translate-x-1/2 -translate-y-1/2 rounded-(--radius-sheet) border border-line bg-surface p-5 shadow-xl moderation-focus"
        >
          <Dialog.Title className="font-verse text-xl font-bold">{copy.title}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-ink-soft">
            {correcting && !linking ? 'يظهر التصحيح للقرّاء بجانب المنشور.' : copy.description}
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
              if (linking && selectedId) data.set('sourceLink', `/verses/${selectedId}`);
              if (intent === 'withdraw_attribution_correction') {
                data.set('shownCorrection', initialCorrection ?? '');
                data.set('shownSource', initialSourceId ?? '');
              }
              startTransition(async () => {
                try {
                  const result = CONTENT_INTENTS.includes(intent)
                    ? await moderatePostContent(data)
                    : await moderatePostDirectly(data);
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
            {linking ? (
              <div className="space-y-2">
                <label className="block text-sm">
                  ابحث في المكتبة
                  <input
                    type="search"
                    className="mt-1 w-full rounded-lg border border-line bg-paper p-2"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="الشاعر، القصيدة، أو نصّ البيت"
                    maxLength={180}
                    disabled={pending}
                  />
                </label>
                {searchFailed ? (
                  <p className="text-sm text-rubric" role="status">
                    تعذّر البحث في المكتبة.
                  </p>
                ) : !shown ? (
                  <p className="text-sm text-ink-soft" role="status">
                    جارٍ البحث عن البيت…
                  </p>
                ) : shown.length ? (
                  <fieldset className="max-h-36 space-y-1 overflow-y-auto" aria-label="نتائج البحث">
                    {shown.map((match) => (
                      <label
                        key={match.id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2 text-sm has-checked:border-gilt has-checked:bg-gilt/5"
                      >
                        <input
                          className="mt-1 accent-gilt"
                          type="radio"
                          name="librarySourceChoice"
                          checked={selectedId === match.id}
                          onChange={() => setSelectedId(match.id)}
                          disabled={pending}
                        />
                        <span className="min-w-0">
                          <span className="block font-semibold">
                            {match.poet ?? 'مجهول القائل'}
                          </span>
                          <span className="block text-ink-soft">{match.title ?? match.sadr}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <p className="text-sm text-ink-soft" role="status">
                    لا نتائج مطابقة في المكتبة.
                  </p>
                )}
                {selectedId ? (
                  <button
                    className="text-sm text-ink-soft underline"
                    type="button"
                    disabled={pending}
                    onClick={() => setSelectedId('')}
                  >
                    ألغِ اختيار المصدر
                  </button>
                ) : null}
              </div>
            ) : null}
            {intent === 'redact_post' ? (
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">ما الذي يُحذف؟</legend>
                {images.length ? (
                  <div className="flex flex-wrap gap-2">
                    {images.map((image, index) => (
                      <label
                        key={image.id}
                        className="relative cursor-pointer overflow-hidden rounded-lg border-2 border-line has-checked:border-rubric"
                      >
                        <input
                          type="checkbox"
                          name="removeImageId"
                          value={image.id}
                          className="absolute end-1 top-1 size-4 accent-rubric"
                          disabled={pending}
                          aria-label={`الصورة ${index + 1}`}
                        />
                        {/* eslint-disable-next-line @next/next/no-img-element -- our own picture route */}
                        <img src={image.url} alt="" className="size-20 object-cover" />
                      </label>
                    ))}
                  </div>
                ) : null}
                <label className="flex items-center gap-2 text-sm has-disabled:opacity-50">
                  <input
                    type="checkbox"
                    name="removeText"
                    value="1"
                    className="accent-rubric"
                    disabled={pending || !canRemoveText}
                  />
                  النص المرافق (تبقى الأبيات أو التسجيل)
                </label>
              </fieldset>
            ) : null}
            <label className="block text-sm">
              {linking && selectedId ? 'سبب التصحيح (للإدارة فقط)' : copy.label}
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
            {intent === 'purge_post' ? (
              <label className="block text-sm">
                للتأكيد اكتب «{PURGE_CONFIRMATION}»
                <input
                  name="confirm"
                  autoComplete="off"
                  className="mt-1 w-full rounded-lg border border-line bg-paper p-2"
                  disabled={pending}
                />
              </label>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-rubric">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                variant={DANGER_INTENTS.includes(intent) ? 'danger' : 'primary'}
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
