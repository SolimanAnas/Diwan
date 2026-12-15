'use client';

import { useRouter } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useActionState, useId } from 'react';
import { publishPost, type PublishState } from '@/app/actions/posts';
import { submitKeepingInput } from '@/lib/forms';
import type { PostView } from '@/lib/posts';
import { FormattedTextarea } from './formatted-textarea';
import { QuotedPost } from './quoted-post';
import { Button } from './ui/button';

/** Write a thought about a post and publish it with the post embedded beneath. */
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
  const fieldId = useId();
  const [state, action, pending] = useActionState<PublishState, FormData>(
    async (previous, formData) => {
      const result = await publishPost(previous, formData);
      if (result.status === 'published' && result.postId) {
        onOpenChange(false);
        router.push(`/posts/${result.postId}`);
        return { status: 'idle' };
      }
      return result;
    },
    { status: 'idle' },
  );

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <Dialog.Content
          dir="rtl"
          className="fixed start-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-(--radius-sheet) border border-line bg-surface p-5 shadow-xl"
        >
          <Dialog.Title className="font-verse text-xl font-bold">اقتبس المنشور</Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-ink-soft">
            اكتب رأيك أو قراءتك، ويظهر المنشور تحتها.
          </Dialog.Description>
          <form
            method="post"
            onSubmit={submitKeepingInput(action)}
            className="mt-4 space-y-3"
            noValidate
          >
            <input type="hidden" name="kind" value="thought" />
            <input type="hidden" name="quotedPostId" value={post.id} />
            <div className="manuscript-surface block">
              <label htmlFor={`${fieldId}-body`} className="sr-only">
                تعليقك على المنشور
              </label>
              <FormattedTextarea
                id={`${fieldId}-body`}
                name="body"
                rows={4}
                maxLength={4000}
                autoFocus
                placeholder="ما الذي استوقفك فيه؟"
                toolbarClassName="px-3 pt-2"
                className="block min-h-28 w-full resize-none bg-transparent px-4 py-3 text-lg leading-8 text-ink outline-none placeholder:text-ink-soft/70"
              />
            </div>
            <QuotedPost quote={{ postId: post.id, post }} />
            {state.status === 'error' && state.message ? (
              <p role="alert" className="text-sm text-danger">
                {state.message}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={pending}>
                {pending ? 'يُنشر…' : 'انشر الاقتباس'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                تراجع
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
