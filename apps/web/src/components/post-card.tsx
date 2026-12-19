import Link from 'next/link';
import { formatRelativeTime } from '@/lib/format';
import type { GroupPostTools } from '@/lib/group-rules';
import type { PostView } from '@/lib/posts';
import { Avatar } from './avatar';
import { AvatarFrame } from './avatar-frame';
import { Poetry } from './poetry';
import { PostActions } from './post-actions';
import { PostAttribution } from './post-attribution';
import { PostAudio } from './post-audio';
import { PostCollapse } from './post-collapse';
import { PostGallery } from './post-gallery';
import { PostPoll } from './post-poll';
import { PostVerse } from './post-verse';
import { QuotedPost } from './quoted-post';
import { RepostIcon } from './repost-icon';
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
  /** The group whose page this is: its own «في …» badge would only repeat the page. */
  withinGroupId?: string;
  /** Pin and take-out tools for those who run that group. */
  groupTools?: GroupPostTools;
}

export function PostCard({
  post,
  signedIn,
  canModerate = false,
  linkToPost = true,
  framed = false,
  withinGroupId,
  groupTools,
}: PostCardProps) {
  const createdAt = new Date(post.createdAt);
  const time = (
    <time dateTime={post.createdAt} title={createdAt.toISOString()}>
      {formatRelativeTime(createdAt)}
    </time>
  );

  return (
    <article
      className={`px-3 py-3 sm:px-4 ${
        framed
          ? 'rounded-3xl border border-line/80 bg-surface shadow-[0_8px_24px_-16px_rgb(80_55_10/0.35)] transition-[box-shadow,border-color] duration-200 hover:border-line hover:shadow-[0_14px_32px_-18px_rgb(80_55_10/0.45)]'
          : ''
      }`}
      aria-labelledby={`post-${post.id}-author`}
    >
      {post.repostedBy ? (
        <p className="mb-1.5 flex items-center gap-1.5 ps-1 text-sm text-ink-soft">
          <RepostIcon className="size-4" />
          {post.repostedBy.isViewer ? (
            'أعدت نشره'
          ) : (
            <>
              <Link href={`/u/${post.repostedBy.handle}`} className="font-medium hover:underline">
                <bdi>{post.repostedBy.displayName}</bdi>
              </Link>{' '}
              {post.repostedBy.feminine ? 'أعادت نشره' : 'أعاد نشره'}
            </>
          )}
        </p>
      ) : null}
      <header className="flex items-start gap-2.5">
        <Link
          href={`/u/${post.author.handle}`}
          aria-hidden="true"
          tabIndex={-1}
          className="relative shrink-0 rounded-full transition-opacity duration-150 [--avatar-size:2.75rem] hover:opacity-90"
        >
          <AvatarFrame frame={post.author.frameKey} avatarPx={44} reserve>
            <Avatar
              displayName={post.author.displayName}
              avatarUrl={post.author.avatarUrl}
              sizeClass="size-11 text-xl"
            />
          </AvatarFrame>
        </Link>
        <div className="min-w-0 flex-1 leading-snug">
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <Link
              id={`post-${post.id}-author`}
              href={`/u/${post.author.handle}`}
              className="text-base font-semibold wrap-anywhere text-ink hover:underline"
            >
              <bdi>{post.author.displayName}</bdi>
            </Link>
            <bdi dir="ltr" className="text-sm wrap-anywhere text-ink-soft">
              @{post.author.handle}
            </bdi>
            <span aria-hidden="true" className="text-sm text-ink-soft/70">
              ·
            </span>
            <span className="text-sm text-ink-soft">
              {linkToPost ? (
                <Link href={`/posts/${post.id}`} className="hover:text-ink hover:underline">
                  {time}
                </Link>
              ) : (
                time
              )}
              {post.editedAt ? <span> · معدَّل</span> : null}
              {post.editedByTeam ? (
                <span data-testid="edited-by-team"> · عدّلته إدارة ديوان</span>
              ) : null}
            </span>
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full bg-selected/70 px-2.5 py-0.5 text-xs font-medium text-ink">
              {post.kind === 'recitation' && post.attribution === 'original'
                ? 'إلقاء من نظمه'
                : KIND_LABELS[post.kind]}
            </span>
            {post.group && post.group.id !== withinGroupId ? (
              <Link
                href={`/groups/${post.group.id}`}
                className="inline-block rounded-full border border-line/70 bg-paper/75 px-2.5 py-0.5 text-xs wrap-anywhere text-ink-soft transition-colors hover:border-ink-soft hover:text-ink"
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

        <div className="mt-2.5">
          <PostCollapse enabled={linkToPost}>
            <div className="space-y-2">
              {/* The pictures lead, above the words. */}
              <PostGallery images={post.images} />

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
                // The verse is the post: the fold in a feed never cuts through it.
                <div data-collapse-keep>
                  <PostVerse>
                    <Verse sadr={post.verse.sadr} ajuz={post.verse.ajuz} className="verse-post" />
                  </PostVerse>
                </div>
              ) : post.poetryLines ? (
                <div data-collapse-keep>
                  <PostVerse>
                    <Poetry lines={post.poetryLines} className="verse-post" />
                  </PostVerse>
                </div>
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

              {post.quote ? <QuotedPost post={post.quote.post} /> : null}
            </div>
          </PostCollapse>
        </div>

        <PostActions
          post={post}
          signedIn={signedIn}
          canModerate={canModerate}
          groupTools={groupTools}
          withinGroupId={withinGroupId}
        />
      </div>
    </article>
  );
}
