import Link from 'next/link';
import { formatRelativeTime } from '@/lib/format';
import type { PostView } from '@/lib/posts';
import { Avatar } from './avatar';

/** The first verse a post carries: its own lines, or the library verse it recites. */
function firstVerse(post: PostView): { sadr: string; ajuz: string | null } | null {
  return post.poetryLines?.[0] ?? post.verse ?? null;
}

/**
 * A post shown inside a quote post: a compact, linked card. When the viewer can no
 * longer see it (deleted, hidden, or a block between them), a quiet note takes its place.
 */
export function QuotedPost({ post }: { post: PostView | null }) {
  if (!post) {
    return (
      <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-ink-soft">
        المنشور المقتبس لم يعد متاحًا.
      </p>
    );
  }
  const verse = firstVerse(post);
  const more = (post.poetryLines?.length ?? 0) > 1;
  const text = post.body?.trim();
  const picture = post.images[0];
  return (
    <Link
      href={`/posts/${post.id}`}
      className="flex gap-3 rounded-2xl border border-line bg-paper/60 p-3 transition-colors hover:border-ink-soft hover:bg-paper"
      data-testid="quoted-post"
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="flex min-w-0 items-center gap-1.5 text-sm">
          <Avatar
            displayName={post.author.displayName}
            avatarUrl={post.author.avatarUrl}
            sizeClass="size-6 text-xs"
          />
          <bdi className="truncate font-semibold text-ink">{post.author.displayName}</bdi>
          <bdi dir="ltr" className="truncate text-ink-soft">
            @{post.author.handle}
          </bdi>
          <span aria-hidden="true" className="text-ink-soft/70">
            ·
          </span>
          <time dateTime={post.createdAt} className="shrink-0 text-ink-soft">
            {formatRelativeTime(new Date(post.createdAt))}
          </time>
        </p>
        {verse ? (
          <p className="text-center font-verse text-lg leading-8 font-bold text-ink">
            <span className="block">{verse.sadr}</span>
            {verse.ajuz ? <span className="block">{verse.ajuz}</span> : null}
            {more ? <span className="block text-sm font-normal text-ink-soft">…</span> : null}
          </p>
        ) : null}
        {text ? (
          <p
            dir="auto"
            className={`line-clamp-4 text-sm leading-6 whitespace-pre-line ${
              verse ? 'text-ink-soft' : 'text-ink'
            }`}
          >
            {text}
          </p>
        ) : null}
        {!verse && !text && post.audio ? <p className="text-sm text-ink-soft">تسجيل صوتي</p> : null}
      </div>
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element -- our own picture route, already shrunk
        <img
          src={picture.url}
          alt={picture.alt ?? 'صورة في المنشور المقتبس'}
          width={picture.width}
          height={picture.height}
          loading="lazy"
          className="size-20 shrink-0 self-center rounded-xl object-cover"
        />
      ) : null}
    </Link>
  );
}
