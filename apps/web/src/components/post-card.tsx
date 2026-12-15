import Link from 'next/link';
import { formatRelativeTime } from '@/lib/format';
import type { PostView } from '@/lib/posts';
import { Avatar } from './avatar';
import { AvatarFrame } from './avatar-frame';
import { Poetry } from './poetry';
import { PostActions } from './post-actions';
import { PostAttribution } from './post-attribution';
import { PostAudio } from './post-audio';
import { PostCollapse } from './post-collapse';
import { PostPoll } from './post-poll';
import { PostVerse } from './post-verse';
import { QuotedPost } from './quoted-post';
import { RichText } from './rich-text';
import { Verse } from './verse';

const KIND_LABELS: Record<PostView['kind'], string> = {
  verse: 'بيت',
  poem: 'قصيدة',
  original: 'من نظمه',
  thought: 'خاطرة',
  recitation: 'إلقاء',
};

interface PostCardProps {
  post: PostView;
  signedIn: boolean;
  canModerate?: boolean;
  /** Link the timestamp to the post page (off on the post page itself). */
  linkToPost?: boolean;
  /** Raised, rounded card (the مجلس feed) instead of a flat row. */
  framed?: boolean;
}

export function PostCard({
  post,
  signedIn,
  canModerate = false,
  linkToPost = true,
  framed = false,
}: PostCardProps) {
  const createdAt = new Date(post.createdAt);
  const time = (
    <time dateTime={post.createdAt} title={createdAt.toISOString()}>
      {formatRelativeTime(createdAt)}
    </time>
  );

  return (
    <article
      className={`px-3 py-2.5 sm:px-4 ${
        framed
          ? 'rounded-3xl border border-line/80 bg-surface shadow-[0_8px_24px_-16px_rgb(80_55_10/0.35)]'
          : ''
      }`}
      aria-labelledby={`post-${post.id}-author`}
    >
      {post.repostedBy ? (
        <p
          className="mb-1.5 flex items-center gap-1.5 ps-1 text-sm text-ink-soft"
          data-testid="reposted-by"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 10V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 14v1a3 3 0 0 1-3 3H5M8 21l-3-3 3-3" />
          </svg>
          <Link href={`/u/${post.repostedBy.handle}`} className="hover:underline">
            {post.repostedBy.gender === 'female' ? 'أعادت نشره' : 'أعاد نشره'}{' '}
            <bdi>{post.repostedBy.displayName}</bdi>
          </Link>
        </p>
      ) : null}
      <header className="flex items-center gap-2.5">
        <Link
          href={`/u/${post.author.handle}`}
          aria-hidden="true"
          tabIndex={-1}
          className="shrink-0 [--avatar-size:2.5rem]"
        >
          <AvatarFrame frame={post.author.frameKey} avatarPx={40} reserve>
            <Avatar displayName={post.author.displayName} avatarUrl={post.author.avatarUrl} />
          </AvatarFrame>
        </Link>
        <div className="min-w-0 flex-1 text-sm leading-snug">
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <Link
              id={`post-${post.id}-author`}
              href={`/u/${post.author.handle}`}
              className="text-base font-semibold wrap-anywhere text-ink hover:underline"
            >
              <bdi>{post.author.displayName}</bdi>
            </Link>
            <bdi dir="ltr" className="wrap-anywhere text-ink-soft">
              @{post.author.handle}
            </bdi>
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-ink-soft">
            <span>
              {linkToPost ? (
                <Link href={`/posts/${post.id}`} className="hover:underline">
                  {time}
                </Link>
              ) : (
                time
              )}
              {post.editedAt ? <span> · معدَّل</span> : null}
            </span>
            <span className="rounded-full border border-line/70 bg-paper/75 px-2 py-px text-xs">
              {post.kind === 'recitation' && post.attribution === 'original'
                ? 'إلقاء من نظمه'
                : KIND_LABELS[post.kind]}
            </span>
            {post.group ? (
              <Link
                href={`/groups/${post.group.id}`}
                className="rounded-full border border-line/70 bg-paper/75 px-2 py-px text-xs wrap-anywhere hover:underline"
                data-testid="post-group"
              >
                في «<bdi>{post.group.name}</bdi>»
              </Link>
            ) : null}
          </p>
        </div>
      </header>

      <div>
        {post.replyTo ? (
          <p className="mt-1 text-sm text-ink-soft">
            ردًّا على{' '}
            <Link href={`/posts/${post.replyTo.postId}`} className="hover:underline">
              {post.replyTo.handle ? <bdi dir="ltr">@{post.replyTo.handle}</bdi> : 'منشور'}
            </Link>
          </p>
        ) : null}

        <div className="mt-1.5">
          <PostCollapse enabled={linkToPost}>
            <div className="space-y-1.5">
              {/* The picture leads, above the words. */}
              {post.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk
                <img
                  src={post.image.url}
                  alt={post.image.alt ?? 'صورة مرفقة بالمنشور'}
                  width={post.image.width}
                  height={post.image.height}
                  loading="lazy"
                  className="max-h-[28rem] w-auto max-w-full rounded-(--radius-sheet) border border-line bg-paper object-contain"
                />
              ) : null}

              {post.kind === 'thought' && post.body ? (
                <RichText text={post.body} className="max-w-[62ch] text-base leading-7" />
              ) : null}
              {post.poll ? (
                <PostPoll postId={post.id} poll={post.poll} signedIn={signedIn} />
              ) : null}

              {(post.kind === 'verse' || post.kind === 'recitation') &&
              post.verse &&
              post.attribution !== 'unverified' ? (
                // Linked to the corpus: show the corpus wording, not the typed one.
                <PostVerse>
                  <Verse sadr={post.verse.sadr} ajuz={post.verse.ajuz} className="verse-post" />
                </PostVerse>
              ) : post.poetryLines ? (
                <PostVerse>
                  <Poetry lines={post.poetryLines} className="verse-post" />
                </PostVerse>
              ) : null}

              {post.kind === 'recitation' && post.poem && !post.verse ? (
                <Link
                  href={`/poems/${post.poem.slug}`}
                  className="flex min-h-14 items-center gap-3 rounded-(--radius-sheet) border border-line bg-paper px-4 py-2.5 transition-colors hover:border-ink-soft"
                >
                  <span className="min-w-0">
                    <span className="block text-xs text-ink-soft">تسجيل قصيدة</span>
                    <span className="block truncate font-verse text-xl font-bold">
                      {post.poem.title ?? 'قصيدة'}
                    </span>
                    {post.poem.poetName ? (
                      <span className="block truncate text-sm text-ink-soft">
                        {post.poem.poetName}
                      </span>
                    ) : null}
                  </span>
                </Link>
              ) : null}

              {post.audio ? (
                <PostAudio audio={post.audio} authorName={post.author.displayName} />
              ) : null}

              {post.kind !== 'thought' && post.body ? (
                <RichText text={post.body} className="max-w-[62ch] text-ink-soft" />
              ) : null}

              {post.kind !== 'thought' ? <PostAttribution post={post} /> : null}
            </div>
          </PostCollapse>
        </div>

        {post.quote ? (
          <div className="mt-2">
            <QuotedPost quote={post.quote} />
          </div>
        ) : null}

        {post.attributionCorrection ? (
          <p className="mb-2 rounded-lg border border-gilt/30 bg-gilt/5 px-3 py-2 text-sm text-ink">
            <span className="font-semibold">تصحيح من إدارة ديوان: </span>
            {post.attributionCorrection}
          </p>
        ) : null}
        <PostActions post={post} signedIn={signedIn} canModerate={canModerate} />
      </div>
    </article>
  );
}
