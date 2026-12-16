'use client';

import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useState, useTransition } from 'react';
import { POST_BODY_MAX } from '@workspace/db/rules';
import { publishPost } from '@/app/actions/posts';
import type { PostView } from '@/lib/posts';
import { FormattedTextarea } from './formatted-textarea';
import { QuotedPost } from './quoted-post';
import { Button } from './ui/button';
import { FormMessage } from './ui/field';

/** Write a thought around someone else's post; the post appears under it as a card. */
export function QuoteDialog({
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

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set('kind', 'thought');
    data.set('quotedPostId', post.id);
    startTransition(async () => {
      const result = await publishPost({ status: 'idle' }, data);
      if (result.status === 'published') {
        onOpenChange(false);
        router.push(result.postId ? `/posts/${result.postId}` : '/feed');
      } else {
        setError(result.message ?? 'تعذّر النشر.');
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
          <Dialog.Title className="font-verse text-xl font-bold">اقتبس المنشور</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-ink-soft">
            اكتب رأيك، ويظهر المنشور تحته.
          </Dialog.Description>
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor={`quote-${post.id}`} className="sr-only">
                تعليقك
              </label>
              <FormattedTextarea
                id={`quote-${post.id}`}
                name="body"
                rows={4}
                required
                maxLength={POST_BODY_MAX}
                placeholder="ماذا تقول في هذا؟"
                toolbarClassName="mb-1.5"
                className="block w-full rounded-(--radius-control) border border-line bg-surface px-3 py-2 text-base leading-relaxed text-ink hover:border-ink-soft"
              />
            </div>
            <div className="pointer-events-none" aria-hidden="true">
              <QuotedPost post={post} />
            </div>
            {error ? <FormMessage tone="error">{error}</FormMessage> : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={pending}>
                {pending ? 'جارٍ النشر…' : 'انشر'}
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
