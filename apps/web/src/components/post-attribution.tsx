import Link from 'next/link';
import { normalizeForSearch } from '@workspace/arabic';
import { POST_ATTRIBUTION_LABELS } from '@/lib/labels';
import type { PostView } from '@/lib/posts';
import { VerifiedSeal } from './trust-marks';

/**
 * The label on a post, and what it rests on. «موثّق» and «مرجّح» link to the
 * corpus verse; «غير موثّق» says plainly that nothing was verified.
 */
export function PostAttribution({ post }: { post: PostView }) {
  // On a recitation the label is about the written text, never the recording.
  const label =
    post.kind === 'recitation' && post.attribution === 'verified'
      ? 'النص موثّق'
      : POST_ATTRIBUTION_LABELS[post.attribution];
  const linkClass = 'underline decoration-line underline-offset-4 hover:decoration-ink';

  if (post.attribution === 'original') {
    return (
      <p className="text-sm text-ink-soft">
        <span className="font-medium text-ink">{label}</span>
        {post.kind === 'original' || post.kind === 'recitation' ? ' من نظم صاحبه' : null}
      </p>
    );
  }

  if (post.libraryMatch) {
    const match = post.libraryMatch;
    const hasDifferentClaim =
      post.claimedPoet &&
      (match.disputed ||
        !match.poetName ||
        normalizeForSearch(post.claimedPoet) !== normalizeForSearch(match.poetName));
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
        <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
          <VerifiedSeal className="size-4" />
          موثّق في ديوان
        </span>
        {match.disputed ? (
          <span>ورد بأكثر من نسبة</span>
        ) : (
          <Link href={`/poems/${match.poemSlug}#v${match.position}`} className={linkClass}>
            {match.poetName ?? match.poemTitle ?? 'اقرأ في المكتبة'}
          </Link>
        )}
        {hasDifferentClaim ? <span>ينسبه الناشر إلى {post.claimedPoet}.</span> : null}
      </p>
    );
  }

  if (post.verse && (post.attribution === 'verified' || post.attribution === 'likely')) {
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
        {post.attribution === 'verified' ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
            <VerifiedSeal className="size-4" />
            {label}
          </span>
        ) : (
          <span
            className="font-semibold text-ink"
            title="تطابق قوي لكنه لا يكفي للجزم، أو أكده الناشر"
          >
            {label}
          </span>
        )}
        <span>
          {post.verse.poetSlug && post.verse.poetName ? (
            <Link href={`/poets/${post.verse.poetSlug}`} className={linkClass}>
              {post.verse.poetName}
            </Link>
          ) : (
            'مجهول القائل'
          )}
          {post.verse.poemTitle ? (
            <>
              ، من{' '}
              <Link href={`/verses/${post.verse.id}`} className={linkClass}>
                «{post.verse.poemTitle}»
              </Link>
            </>
          ) : null}
        </span>
      </p>
    );
  }

  return (
    <p className="text-sm text-ink-soft">
      <span className="font-medium">{label}</span>
      {post.claimedPoet ? `: ينسبه الناشر إلى ${post.claimedPoet}.` : ': لم نتحقّق من نسبة البيت.'}
    </p>
  );
}
