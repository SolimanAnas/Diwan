import { BreadcrumbSeparator } from '@/components/breadcrumb-separator';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Composer } from '@/components/composer';
import { PostCard } from '@/components/post-card';
import { ReplyThread } from '@/components/reply-thread';
import { ButtonLink } from '@/components/ui/button';
import { formatCount, REPLY_FORMS } from '@/lib/format';
import { getPost, getReplies } from '@/lib/posts';
import { ancestorsOf, buildReplyTree, countReplies } from '@/lib/reply-tree';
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
  const [thread, root] = await Promise.all([
    getReplies(rootId, viewerId),
    post.threadRootId ? getPost(post.threadRootId, viewerId) : null,
  ]);
  // Below the post: the replies to it, each answer under the reply it answers.
  const replies = buildReplyTree(rootId, thread, post.id);
  const replyCount = countReplies(replies);
  // Above a reply: what it answers, from the first post of the discussion down.
  const above = ancestorsOf(post.id, thread);
  const hiddenBetween = above.length > 1 ? above.length - 1 : 0;
  const parent = above.at(-1) ?? null;

  const canModerate = viewer?.user.role === 'admin';

  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-2xl px-3 py-3 sm:px-4 sm:py-6">
        <nav
          aria-label="مسار التصفح"
          className="flex flex-wrap items-center gap-1 text-sm text-ink-soft"
        >
          <Link
            href="/feed"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 hover:bg-surface hover:text-ink"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-4 rtl:-scale-x-100"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
            المجلس
          </Link>
          {post.threadRootId ? (
            <>
              <BreadcrumbSeparator />
              <Link
                href={`/posts/${post.threadRootId}`}
                className="inline-flex min-h-9 items-center rounded-full px-2 hover:bg-surface hover:text-ink"
              >
                أول النقاش
              </Link>
            </>
          ) : null}
        </nav>

        {root ? (
          <section aria-label="سياق الرد" className="mt-2" data-testid="reply-context">
            <ol className="border-s-2 border-line/60 ms-3 ps-2 sm:ms-5 sm:ps-3">
              <li>
                <PostCard canModerate={canModerate} post={root} signedIn={signedIn} />
              </li>
              {hiddenBetween > 0 ? (
                <li>
                  <Link
                    href={`/posts/${root.id}`}
                    className="inline-flex min-h-9 items-center rounded-full px-3 text-sm text-ink-soft hover:bg-surface hover:text-ink"
                  >
                    {formatCount(hiddenBetween, REPLY_FORMS)} بينهما في النقاش
                  </Link>
                </li>
              ) : null}
              {parent ? (
                <li>
                  <PostCard canModerate={canModerate} post={parent} signedIn={signedIn} />
                </li>
              ) : null}
            </ol>
          </section>
        ) : null}

        <div className="mt-2">
          <PostCard
            canModerate={canModerate}
            post={post}
            signedIn={signedIn}
            linkToPost={false}
            framed
          />
        </div>

        <section aria-labelledby="replies-heading" className="mt-6">
          <h2
            id="replies-heading"
            className="flex items-center gap-2 px-1 text-sm font-semibold text-ink-soft"
          >
            {replyCount === 0 ? 'لا ردود بعد' : formatCount(replyCount, REPLY_FORMS)}
          </h2>
          {replyCount > 0 ? (
            // A rail on the start side ties the replies to the post above, as in a thread.
            <div className="ms-3 mt-2 border-s-2 border-line/60 ps-2 sm:ms-5 sm:ps-3">
              <ReplyThread nodes={replies} signedIn={signedIn} canModerate={canModerate} />
            </div>
          ) : (
            <p className="mt-2 px-1 text-sm text-ink-soft">كن أول من يردّ على هذا المنشور.</p>
          )}
        </section>

        <section
          id="reply"
          aria-labelledby="reply-heading"
          className="mt-8 scroll-mt-24 rounded-3xl border border-line/80 bg-surface p-4 shadow-[0_8px_24px_-16px_rgb(80_55_10/0.35)] sm:p-5"
        >
          <h2 id="reply-heading" className="font-verse text-2xl font-bold">
            ردّ
          </h2>
          <p className="mt-0.5 text-sm text-ink-soft">
            على <bdi dir="ltr">@{post.author.handle}</bdi>
          </p>
          {signedIn ? (
            <div className="mt-4">
              <Composer
                replyTo={{ id: post.id, handle: post.author.handle }}
                initialKind="verse"
                voice={viewer ? await publishingVoiceStatus(viewer.user.id) : null}
              />
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-ink-soft">ادخل المجلس لتردّ ببيت أو بكلمة.</p>
              <ButtonLink
                href={`/sign-in?next=${encodeURIComponent(`/posts/${post.id}`)}`}
                className="min-h-10 px-4 text-sm"
              >
                ادخل المجلس
              </ButtonLink>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
