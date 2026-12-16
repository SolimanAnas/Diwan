'use client';

import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useState, useTransition } from 'react';
import { editPost } from '@/app/actions/posts';
import { announcePostChange } from '@/lib/post-changes';
import type { PostView } from '@/lib/posts';
import { FormattedTextarea } from './formatted-textarea';
import { ImageField } from './image-field';
import { Button } from './ui/button';
import { FormMessage } from './ui/field';

const inputClass =
  'block w-full rounded-(--radius-control) border border-line bg-surface px-3 py-2 font-verse text-lg leading-loose text-ink hover:border-ink-soft';

/** Edit a post, including its quoted verse or original lines. Audio stays untouched. */
export function PostEditor({
  post,
  open,
  onOpenChange,
}: {
  post: PostView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const quote = post.kind === 'verse' && !post.attributionCorrection;
  const own =
    post.kind === 'original' || (post.kind === 'recitation' && post.attribution === 'original');
  const initialLines =
    quote && post.verse && post.attribution !== 'unverified'
      ? [post.verse]
      : (post.poetryLines ?? []);
  const [lines, setLines] = useState(() =>
    initialLines.map(({ sadr, ajuz }) => ({ sadr, ajuz: ajuz ?? '' })),
  );
  const label = post.kind === 'thought' ? 'الخاطرة' : 'التعليق';

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (
      own ||
      (quote &&
        lines.some(
          ({ sadr, ajuz }, i) =>
            sadr !== initialLines[i]?.sadr || ajuz !== (initialLines[i]?.ajuz ?? ''),
        ))
    ) {
      data.set(
        'lines',
        JSON.stringify(lines.map((line) => ({ sadr: line.sadr, ajuz: line.ajuz || null }))),
      );
    }
    startTransition(async () => {
      const result = await editPost(post.id, data);
      if (result.status === 'saved') {
        onOpenChange(false);
        announcePostChange({ type: 'updated', postId: post.id });
        router.refresh();
      } else {
        setError(result.message ?? 'تعذّر حفظ التعديل.');
      }
    });
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setError(null);
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Dialog.Content
          dir="rtl"
          className="fixed start-1/2 top-1/2 z-50 max-h-[90dvh] w-[min(34rem,calc(100vw-1.5rem))] translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-(--radius-sheet) border border-line bg-surface p-5 shadow-xl"
        >
          <Dialog.Title className="font-verse text-xl font-bold">عدّل المنشور</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-ink-soft">
            {quote
              ? 'إذا غيّرت البيت، نبحث عن نسبته من جديد.'
              : post.kind === 'verse' && post.attributionCorrection
                ? 'يمكنك تعديل التعليق والصورة. يبقى البيت كما هو لأن عليه تصحيحًا للنسبة.'
                : 'يظهر على المنشور أنه معدَّل.'}
          </Dialog.Description>
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            {quote || own ? (
              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">{quote ? 'البيت' : 'الأبيات'}</legend>
                <ol className="space-y-2">
                  {lines.map((line, index) => (
                    <li key={index} className="grid gap-2 sm:grid-cols-2">
                      <label className="min-w-0 space-y-1">
                        <span className="text-xs text-ink-soft">صدر البيت</span>
                        <input
                          aria-label={`صدر البيت ${index + 1}`}
                          value={line.sadr}
                          dir="rtl"
                          className={inputClass}
                          onChange={(e) =>
                            setLines((current) =>
                              current.map((l, i) =>
                                i === index ? { ...l, sadr: e.target.value } : l,
                              ),
                            )
                          }
                        />
                      </label>
                      <label className="min-w-0 space-y-1">
                        <span className="text-xs text-ink-soft">عجز البيت (اختياري)</span>
                        <input
                          aria-label={`عجز البيت ${index + 1}`}
                          value={line.ajuz}
                          dir="rtl"
                          className={inputClass}
                          onChange={(e) =>
                            setLines((current) =>
                              current.map((l, i) =>
                                i === index ? { ...l, ajuz: e.target.value } : l,
                              ),
                            )
                          }
                        />
                      </label>
                    </li>
                  ))}
                </ol>
              </fieldset>
            ) : null}
            <div className="space-y-1.5">
              <label htmlFor="post-editor-body" className="text-sm font-medium">
                {label}
              </label>
              <FormattedTextarea
                id="post-editor-body"
                name="body"
                defaultValue={post.body ?? ''}
                rows={post.kind === 'thought' ? 6 : 3}
                maxLength={4000}
                toolbarClassName="mb-1.5"
                className="block w-full rounded-(--radius-control) border border-line bg-surface px-3 py-2 text-base leading-relaxed text-ink hover:border-ink-soft"
              />
            </div>
            <ImageField existing={post.images} />
            {error ? <FormMessage tone="error">{error}</FormMessage> : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={pending}>
                {pending ? 'جارٍ الحفظ…' : 'احفظ'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                إلغاء
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
