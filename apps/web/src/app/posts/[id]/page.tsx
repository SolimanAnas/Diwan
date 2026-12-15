import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Composer } from '@/components/composer';
import { PostCard } from '@/components/post-card';
import { formatCount, REPLY_FORMS } from '@/lib/format';
import { getPost, getReplies } from '@/lib/posts';
import { stripFormatting } from '@/lib/rich-text';
import { getViewer } from '@/lib/viewer';
import { publishingVoiceStatus } from '@/lib/voice';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

const loadPost = cache(async (id: string, viewerId: string | null) =>
  UUID_RE.test(id) ? getPost(id, viewerId) : null,
);

export async function generateMetadata({ params }: PageProps<'/posts/[id]'>): Promise<Metadata> {
  const viewer = await getViewer();
  const post = await loadPost((await params).id, viewer?.user.id ?? null);
  if (!post) return { title: 'منشور غير موجود' };
  const text =
    post.verse?.sadr ??
    post.poetryLines?.[0]?.sadr ??
    stripFormatting(post.body ?? '').slice(0, 140);
  return { title: `${post.author.displayName}: ${text}`, description: text };
}

export default async function PostPage({ params }: PageProps<'/posts/[id]'>) {
  const { id } = await params;
  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const post = await loadPost(id, viewerId);
  if (!post) notFound();

  const signedIn = Boolean(viewer?.profile);
  const rootId = post.threadRootId ?? post.id;
  const replies = (await getReplies(rootId, viewerId)).filter((reply) => reply.id !== post.id);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="مسار التصفح" className="text-sm text-ink-soft">
        <Link href="/feed" className="hover:text-ink hover:underline">
          المجلس
        </Link>
        {post.threadRootId ? (
          <>
            <BreadcrumbSeparator />
            <Link href={`/posts/${post.threadRootId}`} className="hover:text-ink hover:underline">
              أول النقاش
            </Link>
          </>
        ) : null}
      </nav>

      <div className="border-b border-line">
        <PostCard
          canModerate={viewer?.user.role === 'admin'}
          post={post}
          signedIn={signedIn}
          linkToPost={false}
        />
      </div>

      <section aria-labelledby="replies-heading" className="mt-8">
        <h2 id="replies-heading" className="text-sm font-medium text-ink-soft">
          {replies.length === 0 ? 'لا ردود بعد' : formatCount(replies.length, REPLY_FORMS)}
        </h2>
        {replies.length > 0 ? (
          <div className="divide-y divide-line">
            {replies.map((reply) => (
              <PostCard
                canModerate={viewer?.user.role === 'admin'}
                key={reply.id}
                post={reply}
                signedIn={signedIn}
              />
            ))}
          </div>
        ) : null}
      </section>

      <section
        id="reply"
        aria-labelledby="reply-heading"
        className="mt-10 scroll-mt-24 border-t border-line pt-8"
      >
        <h2 id="reply-heading" className="font-verse text-2xl font-bold">
          ردّ
        </h2>
        {signedIn ? (
          <div className="mt-4">
            <Composer
              replyTo={{ id: post.id, handle: post.author.handle }}
              initialKind="verse"
              voice={viewer ? await publishingVoiceStatus(viewer.user.id) : null}
            />
          </div>
        ) : (
          <p className="mt-3 text-ink-soft">
            <Link
              href={`/sign-in?next=${encodeURIComponent(`/posts/${post.id}`)}`}
              className="text-ink underline underline-offset-4"
            >
              ادخل المجلس
            </Link>{' '}
            لتردّ ببيت أو بكلمة.
          </p>
        )}
      </section>
    </div>
  );
}
