'use client';

import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useState, useTransition } from 'react';
import { editPost } from '@/app/actions/posts';
import type { PostView } from '@/lib/posts';
import { FormattedTextarea } from './formatted-textarea';
import { ImageField } from './image-field';
import { Button } from './ui/button';
import { FormMessage } from './ui/field';

const inputClass =
  'block w-full rounded-(--radius-control) border border-line bg-surface px-3 py-2 font-verse text-lg leading-loose text-ink hover:border-ink-soft';

/** Own poetry (written, or recited) can have its lines edited; library-linked verses keep theirs. */
function editsLines(post: PostView): boolean {
  return (
    post.kind === 'original' || (post.kind === 'recitation' && post.attribution === 'original')
  );
}

/** Edit one's own post: its text, own poetry lines, and picture. Recordings stay as recorded. */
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
  const [lines, setLines] = useState(() =>
    (post.poetryLines ?? []).map((line) => ({ sadr: line.sadr, ajuz: line.ajuz ?? '' })),
  );
  const label = post.kind === 'thought' ? 'الخاطرة' : 'التعليق';

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (editsLines(post)) {
      data.set(
        'lines',
        JSON.stringify(lines.map((line) => ({ sadr: line.sadr, ajuz: line.ajuz || null }))),
      );
    }
    startTransition(async () => {
      const result = await editPost(post.id, data);
      if (result.status === 'saved') {
        onOpenChange(false);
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
            {post.verse && post.attribution !== 'unverified'
              ? 'يبقى البيت بنسبته الموثّقة؛ تعدّل التعليق والصورة.'
              : 'يظهر على المنشور أنه معدَّل.'}
          </Dialog.Description>
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            {editsLines(post) ? (
              <ol className="space-y-2">
                {lines.map((line, index) => (
                  <li key={index} className="grid gap-2 sm:grid-cols-2">
                    <input
                      aria-label={`صدر البيت ${index + 1}`}
                      value={line.sadr}
                      dir="rtl"
                      className={inputClass}
                      onChange={(e) =>
                        setLines((current) =>
                          current.map((l, i) => (i === index ? { ...l, sadr: e.target.value } : l)),
                        )
                      }
                    />
                    <input
                      aria-label={`عجز البيت ${index + 1}`}
                      value={line.ajuz}
                      dir="rtl"
                      className={inputClass}
                      onChange={(e) =>
                        setLines((current) =>
                          current.map((l, i) => (i === index ? { ...l, ajuz: e.target.value } : l)),
                        )
                      }
                    />
                  </li>
                ))}
              </ol>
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
            <ImageField existingUrl={post.image?.url} />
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
