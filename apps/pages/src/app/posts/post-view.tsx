'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/button';
import { Composer } from '@/components/composer';
import { PostCard } from '@/components/post-card';
import { WithQuery } from '@/components/query-page';
import type { ClientLibrary } from '@/lib/client/library';
import { LibraryGate } from '@/components/use-library';
import { allPosts } from '@/lib/client/posts';
import { updateState, useLocalState } from '@/lib/client/store';

export function PostView() {
  return (
    <WithQuery name="id">
      {(id) => <LibraryGate>{(library) => <Thread id={id} library={library} />}</LibraryGate>}
    </WithQuery>
  );
}

function Thread({ id, library }: { id: string | null; library: ClientLibrary }) {
  const router = useRouter();
  const state = useLocalState();
  const posts = allPosts(library, state);
  const post = posts.find((item) => item.id === id);
  if (!post) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-lg">لم نجد هذا المنشور.</p>
        <Link href="/feed/" className="mt-4 inline-block underline underline-offset-4">
          إلى المجلس
        </Link>
      </div>
    );
  }
  const root = post.replyTo ? posts.find((item) => item.id === post.replyTo) : null;
  const replies = posts.filter((item) => item.replyTo === post.id).reverse();
  const mine = !post.author.sample;

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <Link href="/feed/" className="text-sm text-ink-soft underline-offset-4 hover:underline">
        ← المجلس
      </Link>
      {root ? (
        <p className="mt-3 text-sm text-ink-soft">
          ردًّا على{' '}
          <Link href={`/posts/?id=${root.id}`} className="hover:underline">
            <bdi dir="ltr">@{root.author.handle}</bdi>
          </Link>
        </p>
      ) : null}
      <PostCard post={post} library={library} replyCount={replies.length} linkToPost={false} />
      {mine ? (
        <Button
          variant="danger"
          className="mb-4 min-h-11 text-sm"
          onClick={() => {
            updateState((current) => ({
              ...current,
              posts: current.posts.filter(
                (item) => item.id !== post.id && item.replyTo !== post.id,
              ),
            }));
            router.push('/feed/');
          }}
        >
          احذف المنشور
        </Button>
      ) : null}

      <section aria-label="الردود" className="mt-6 border-t border-line">
        <div className="divide-y divide-line">
          {replies.map((reply) => (
            <PostCard key={reply.id} post={reply} library={library} />
          ))}
        </div>
        <div id="reply" className="mt-6 scroll-mt-24">
          {state.profile ? (
            <Composer
              library={library}
              replyTo={post.id}
              onDone={() => undefined}
              key={replies.length}
            />
          ) : (
            <p className="manuscript-frame p-4 text-center text-sm">
              <Link href="/sign-in/" className="font-medium underline underline-offset-4">
                ادخل المجلس
              </Link>{' '}
              لتردّ.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
