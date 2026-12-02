'use client';

import Link from 'next/link';
import { Verse } from '@/components/verse';
import type { ClientLibrary } from '@/lib/client/library';
import { describeVerse, type PostView } from '@/lib/client/posts';
import { toggle, updateState, useLocalState } from '@/lib/client/store';
import { formatInteger, formatRelativeTime } from '@/lib/format';
import { POST_ATTRIBUTION_LABELS } from '@/lib/labels';

const KIND_LABELS: Record<PostView['kind'], string> = {
  verse: 'بيت',
  poem: 'قصيدة',
  original: 'من نظمه',
  thought: 'خاطرة',
};

const actionClass =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm text-ink-soft hover:bg-ink/5 hover:text-ink';
const iconProps = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  className: 'size-5',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function PostCard({
  post,
  library,
  replyCount = 0,
  linkToPost = true,
}: {
  post: PostView;
  library: ClientLibrary;
  replyCount?: number;
  linkToPost?: boolean;
}) {
  const state = useLocalState();
  const signedIn = Boolean(state.profile);
  const liked = state.likes.includes(post.id);
  const saved = state.saves.includes(post.id);
  const base = post.author.sample ? post.likeCount : 0;
  const likeCount = base + (liked ? 1 : 0);
  const found = describeVerse(library, post.verseId);
  const linkClass = 'underline decoration-line underline-offset-4 hover:decoration-ink';
  const time = (
    <time dateTime={post.createdAt}>{formatRelativeTime(new Date(post.createdAt))}</time>
  );

  return (
    <article className="py-6" aria-labelledby={`post-${post.id}-author`}>
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
        <Link
          id={`post-${post.id}-author`}
          href={`/u/?handle=${post.author.handle}`}
          className="text-base font-semibold text-ink hover:underline"
        >
          {post.author.displayName}
        </Link>
        <bdi dir="ltr" className="text-ink-soft">
          @{post.author.handle}
        </bdi>
        <span className="rounded-full border border-line/70 bg-paper/75 px-2.5 py-0.5 text-xs text-ink-soft">
          {KIND_LABELS[post.kind]}
        </span>
        {post.author.sample ? (
          <span className="rounded-full border border-gilt/40 bg-gilt/10 px-2.5 py-0.5 text-xs text-gilt">
            منشور تجريبي
          </span>
        ) : null}
        <span className="text-ink-soft">
          {linkToPost ? (
            <Link href={`/posts/?id=${post.id}`} className="hover:underline">
              {time}
            </Link>
          ) : (
            time
          )}
        </span>
      </header>

      <div className="mt-4 space-y-4">
        {post.kind === 'thought' && post.body ? (
          <p className="max-w-[62ch] whitespace-pre-line text-lg leading-loose">{post.body}</p>
        ) : null}

        {found && post.attribution !== 'unverified' ? (
          <Verse
            sadr={found.verse.sadr}
            ajuz={found.verse.ajuz}
            poetName={found.poet?.name}
            poemTitle={found.poem.title}
          />
        ) : post.lines ? (
          <div className="space-y-3">
            {post.lines.map((line, index) => {
              const [sadr, ajuz] = line.split(/\s*[*|]\s*/u);
              return <Verse key={index} sadr={sadr ?? line} ajuz={ajuz ?? null} />;
            })}
          </div>
        ) : null}

        {post.kind !== 'thought' && post.body ? (
          <p className="max-w-[62ch] whitespace-pre-line text-ink-soft">{post.body}</p>
        ) : null}

        {post.kind !== 'thought' ? (
          found && (post.attribution === 'verified' || post.attribution === 'likely') ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
              <span
                className={
                  post.attribution === 'verified'
                    ? 'font-semibold text-gilt'
                    : 'font-semibold text-ink'
                }
              >
                {POST_ATTRIBUTION_LABELS[post.attribution]}
              </span>
              <span>
                {found.poet ? (
                  <Link href={`/poets/${found.poet.slug}/`} className={linkClass}>
                    {found.poet.name}
                  </Link>
                ) : (
                  'مجهول القائل'
                )}
                {found.poem.title ? (
                  <>
                    ، من{' '}
                    <Link
                      href={`/poems/${found.poem.slug}/#v${found.verse.position}`}
                      className={linkClass}
                    >
                      «{found.poem.title}»
                    </Link>
                  </>
                ) : null}
              </span>
            </p>
          ) : (
            <p className="text-sm text-ink-soft">
              <span className="font-medium">{POST_ATTRIBUTION_LABELS[post.attribution]}</span>
              {post.attribution === 'original'
                ? ' من نظم صاحبه'
                : post.claimedPoet
                  ? `: يذكر الناشر أنه لـ${post.claimedPoet}، ولم نتحقق من ذلك.`
                  : ': لم نجده في المكتبة.'}
            </p>
          )
        ) : null}
      </div>

      <div className="mt-3 -ms-2 flex flex-wrap items-center gap-1">
        <button
          type="button"
          className={actionClass}
          aria-pressed={liked}
          aria-label={liked ? 'إلغاء الإعجاب' : 'أعجبني'}
          onClick={() =>
            updateState((current) =>
              current.profile ? { ...current, likes: toggle(current.likes, post.id) } : current,
            )
          }
          disabled={!signedIn}
          title={signedIn ? undefined : 'ادخل المجلس لتعجب بالمنشورات'}
        >
          <svg {...iconProps} fill={liked ? 'currentColor' : 'none'}>
            <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
          </svg>
          <span className="tabular-nums">{formatInteger(likeCount)}</span>
        </button>
        <Link href={`/posts/?id=${post.id}#reply`} className={actionClass} aria-label="ردود">
          <svg {...iconProps}>
            <path d="M4 5h16v11H9l-5 4z" />
          </svg>
          <span className="tabular-nums">{formatInteger(replyCount)}</span>
        </Link>
        <button
          type="button"
          className={actionClass}
          aria-pressed={saved}
          aria-label={saved ? 'إزالة من المحفوظات' : 'احفظ'}
          onClick={() =>
            updateState((current) =>
              current.profile ? { ...current, saves: toggle(current.saves, post.id) } : current,
            )
          }
          disabled={!signedIn}
          title={signedIn ? undefined : 'ادخل المجلس لتحفظ المنشورات'}
        >
          <svg {...iconProps} fill={saved ? 'currentColor' : 'none'}>
            <path d="M6 4h12v16l-6-4-6 4z" />
          </svg>
        </button>
      </div>
    </article>
  );
}
