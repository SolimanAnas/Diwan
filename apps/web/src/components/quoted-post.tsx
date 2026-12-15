import Link from 'next/link';
import type { PostView } from '@/lib/posts';

/** Verses shown in an embed: the rest is on the post's own page. */
const QUOTED_LINES = 2;

/**
 * The post a quote post embeds, compact and linking to it. Plain text only: links inside
 * (mentions, verse sharing) would nest inside this one.
 */
export function QuotedPost({ quote }: { quote: NonNullable<PostView['quote']> }) {
  const post = quote.post;
  if (!post) {
    return (
      <p
        className="rounded-2xl border border-dashed border-line px-3 py-2.5 text-sm text-ink-soft"
        data-testid="quoted-post-unavailable"
      >
        المنشور المقتبس لم يعد متاحًا.
      </p>
    );
  }

  const lines =
    post.verse && post.attribution !== 'unverified'
      ? [{ sadr: post.verse.sadr, ajuz: post.verse.ajuz }]
      : (post.poetryLines ?? []);
  const poet = post.verse?.poetName ?? post.poem?.poetName ?? post.claimedPoet;

  return (
    <Link
      href={`/posts/${post.id}`}
      className="block rounded-2xl border border-line bg-paper/60 px-3 py-2.5 transition-colors hover:border-ink-soft"
      data-testid="quoted-post"
    >
      <span className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
        <bdi className="font-semibold text-ink">{post.author.displayName}</bdi>
        <bdi dir="ltr" className="text-ink-soft">
          @{post.author.handle}
        </bdi>
      </span>
      {lines.length > 0 ? (
        <span className="mt-1 block space-y-0.5 font-verse text-lg leading-8 text-ink">
          {lines.slice(0, QUOTED_LINES).map((line, index) => (
            <span key={index} className="block">
              {line.sadr}
              {line.ajuz ? <span className="text-ink-soft"> ۞ </span> : null}
              {line.ajuz}
            </span>
          ))}
          {lines.length > QUOTED_LINES ? <span className="block text-ink-soft">…</span> : null}
        </span>
      ) : post.poem ? (
        <span className="mt-1 block font-verse text-lg font-bold text-ink">
          {post.poem.title ?? 'قصيدة'}
        </span>
      ) : null}
      {poet && post.kind !== 'thought' && post.attribution !== 'original' ? (
        <span className="block text-sm text-ink-soft">{poet}</span>
      ) : null}
      {post.body ? (
        <span className="mt-1 line-clamp-3 block text-sm leading-6 whitespace-pre-line text-ink-soft">
          {post.body}
        </span>
      ) : null}
    </Link>
  );
}
