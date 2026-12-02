import Link from 'next/link';
import { formatRelativeTime } from '@/lib/format';
import type { PostView } from '@/lib/posts';
import { Poetry } from './poetry';
import { PostActions } from './post-actions';
import { PostAttribution } from './post-attribution';
import { PostAudio } from './post-audio';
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
  /** Link the timestamp to the post page (off on the post page itself). */
  linkToPost?: boolean;
  compact?: boolean;
}

export function PostCard({ post, signedIn, linkToPost = true, compact = false }: PostCardProps) {
  const createdAt = new Date(post.createdAt);
  const time = (
    <time dateTime={post.createdAt} title={createdAt.toISOString()}>
      {formatRelativeTime(createdAt)}
    </time>
  );

  return (
    <article className="py-6" aria-labelledby={`post-${post.id}-author`}>
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
        <Link
          id={`post-${post.id}-author`}
          href={`/u/${post.author.handle}`}
          className="text-base font-semibold text-ink hover:underline"
        >
          {post.author.displayName}
        </Link>
        <bdi dir="ltr" className="text-ink-soft">
          @{post.author.handle}
        </bdi>
        <span className="rounded-full border border-line/70 bg-paper/75 px-2.5 py-0.5 text-xs text-ink-soft">
          {post.kind === 'recitation' && post.attribution === 'original'
            ? 'إلقاء من نظمه'
            : KIND_LABELS[post.kind]}
        </span>
        <span className="text-ink-soft">
          {linkToPost ? (
            <Link href={`/posts/${post.id}`} className="hover:underline">
              {time}
            </Link>
          ) : (
            time
          )}
        </span>
      </header>

      {post.replyTo ? (
        <p className="mt-1 text-sm text-ink-soft">
          ردًّا على{' '}
          <Link href={`/posts/${post.replyTo.postId}`} className="hover:underline">
            {post.replyTo.handle ? <bdi dir="ltr">@{post.replyTo.handle}</bdi> : 'منشور'}
          </Link>
        </p>
      ) : null}

      <div className="mt-4 space-y-4">
        {post.kind === 'thought' && post.body ? (
          <p className="max-w-[62ch] whitespace-pre-line text-lg leading-loose">{post.body}</p>
        ) : null}

        {(post.kind === 'verse' || post.kind === 'recitation') &&
        post.verse &&
        post.attribution !== 'unverified' ? (
          // Linked to the corpus: show the corpus wording, not the typed one.
          <Verse
            sadr={post.verse.sadr}
            ajuz={post.verse.ajuz}
            className={compact ? 'verse-compact' : undefined}
          />
        ) : post.poetryLines ? (
          <Poetry lines={post.poetryLines} compact={compact} />
        ) : null}

        {post.audio ? <PostAudio audio={post.audio} authorName={post.author.displayName} /> : null}

        {post.kind !== 'thought' && post.body ? (
          <p className="max-w-[62ch] whitespace-pre-line text-ink-soft">{post.body}</p>
        ) : null}

        {post.kind !== 'thought' ? <PostAttribution post={post} /> : null}
      </div>

      <PostActions post={post} signedIn={signedIn} />
    </article>
  );
}
