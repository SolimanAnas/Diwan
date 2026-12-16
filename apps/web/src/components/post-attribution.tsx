'use client';

import { normalizeForSearch } from '@workspace/arabic';
import {
  ARCHIVE_HINT_COOKIE,
  getSqliteStatus,
  querySqliteExactVerseSource,
  useSqliteStatus,
  type ArchiveVerseSource,
} from '@workspace/archive-client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { POST_ATTRIBUTION_LABELS } from '@/lib/labels';
import type { PostView } from '@/lib/posts';
import { VerifiedSeal } from './trust-marks';

const linkClass = 'underline decoration-line underline-offset-4 hover:decoration-ink';
const archiveMatches = new Map<string, Promise<ArchiveVerseSource | null>>();

function lookupArchive(key: string, text: string) {
  const existing = archiveMatches.get(key);
  if (existing) return existing;
  const lookup = querySqliteExactVerseSource(text).catch(() => {
    archiveMatches.delete(key);
    return null;
  });
  if (archiveMatches.size >= 160) archiveMatches.delete(archiveMatches.keys().next().value!);
  archiveMatches.set(key, lookup);
  return lookup;
}

function useArchiveMatch(text: string) {
  const status = useSqliteStatus(false);
  const key = text && status?.installed && status.version ? `${status.version}:${text}` : '';
  const [result, setResult] = useState<{ key: string; match: ArchiveVerseSource | null } | null>(
    null,
  );

  useEffect(() => {
    if (text && !status && document.cookie.split('; ').includes(`${ARCHIVE_HINT_COOKIE}=1`)) {
      void getSqliteStatus();
    }
  }, [text, status]);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    void lookupArchive(key, text).then((match) => {
      if (!cancelled) setResult({ key, match });
    });
    return () => {
      cancelled = true;
    };
  }, [key, text]);

  return result?.key === key ? result.match : null;
}

export function PostAttribution({ post }: { post: PostView }) {
  const { attribution, verse, libraryMatch, attributionCorrection } = post;
  const line = post.poetryLines?.length === 1 ? post.poetryLines[0] : null;
  const text = line ? normalizeForSearch([line.sadr, line.ajuz].filter(Boolean).join(' ')) : '';
  const archiveMatch = useArchiveMatch(
    !libraryMatch &&
      (attribution === 'likely' || attribution === 'unverified') &&
      (post.kind === 'verse' || post.kind === 'recitation')
      ? text
      : '',
  );
  const source = libraryMatch ?? archiveMatch;
  const verified = Boolean(
    source || (attribution === 'verified' && verse && !attributionCorrection),
  );

  if (verified) {
    const poetSlug = source?.poetSlug ?? (!source ? verse?.poetSlug : null);
    const poetName = source?.poetName ?? (!source ? verse?.poetName : null);
    const poemTitle = source?.poemTitle ?? (!source ? verse?.poemTitle : null);
    const poemHref = source
      ? `/poems/${source.poemSlug}#v${source.position}`
      : `/verses/${verse!.id}`;
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
        <span className="inline-flex items-center gap-1.5 font-semibold text-gilt">
          <VerifiedSeal className="size-4" />
          النص موثّق
        </span>
        {source?.disputed ? (
          <Link href={`/library?q=${encodeURIComponent(text)}`} className={linkClass}>
            ورد بأكثر من نسبة
          </Link>
        ) : (
          <span>
            {poetSlug && poetName ? (
              <Link href={`/poets/${poetSlug}`} className={linkClass}>
                {poetName}
              </Link>
            ) : (
              poetName
            )}
            {poetName && poemTitle ? '، من ' : poetName ? ' · ' : null}
            <Link href={poemHref} className={linkClass}>
              {poemTitle ? `«${poemTitle}»` : 'اقرأ في المكتبة'}
            </Link>
          </span>
        )}
      </p>
    );
  }

  const label = POST_ATTRIBUTION_LABELS[attribution];
  if (attributionCorrection) {
    return (
      <p className="mb-2 rounded-lg border border-gilt/30 bg-gilt/5 px-3 py-2 text-sm text-ink">
        <span className="font-semibold">تصحيح النسبة: </span>
        {attributionCorrection}
      </p>
    );
  }

  return (
    <p className="text-sm text-ink-soft">
      <span className="font-medium text-ink">{label}</span>
      {attribution === 'original' && (post.kind === 'original' || post.kind === 'recitation')
        ? ' من نظم صاحبه'
        : null}
      {attribution === 'unverified' && post.claimedPoet
        ? `: ينسبه الناشر إلى ${post.claimedPoet}.`
        : null}
      {attribution === 'likely' && verse?.poemTitle ? (
        <>
          {' · '}
          <Link href={`/verses/${verse.id}`} className={linkClass}>
            {verse.poetName ? `${verse.poetName}، من ` : ''}«{verse.poemTitle}»
          </Link>
        </>
      ) : null}
    </p>
  );
}
