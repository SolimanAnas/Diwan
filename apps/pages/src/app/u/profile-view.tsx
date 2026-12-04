'use client';

import Link from 'next/link';
import { Button, buttonClass } from '@/components/button';
import { PostCard } from '@/components/post-card';
import { WithQuery } from '@/components/query-page';
import { RankBadge } from '@/components/rank-badge';
import { UiIcon } from '@/components/ui-icon';
import { ACHIEVEMENT_MAP, unlockedAchievementKeys } from '@/lib/client/achievements';
import type { ClientLibrary } from '@/lib/client/library';
import { LibraryGate } from '@/components/use-library';
import { allPosts, SAMPLE_AUTHORS } from '@/lib/client/posts';
import { toggle, updateState, useLocalState } from '@/lib/client/store';
import { formatCount, formatInteger, POST_FORMS } from '@/lib/format';

export function ProfileView() {
  return (
    <WithQuery name="handle">
      {(handle) => (
        <LibraryGate>{(library) => <Profile handle={handle} library={library} />}</LibraryGate>
      )}
    </WithQuery>
  );
}

function Profile({ handle, library }: { handle: string | null; library: ClientLibrary }) {
  const state = useLocalState();
  const own = state.profile && state.profile.handle === handle ? state.profile : null;
  const sample = SAMPLE_AUTHORS.find((author) => author.handle === handle);
  const person = own ? { displayName: own.displayName, handle: own.handle, bio: own.bio } : sample;
  if (!person) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <p className="text-lg">لم نجد هذا الملف.</p>
        <Link href="/feed/" className="mt-4 inline-block underline underline-offset-4">
          إلى المجلس
        </Link>
      </div>
    );
  }
  const posts = allPosts(library, state).filter(
    (post) => post.author.handle === person.handle && !post.replyTo,
  );
  const following = state.follows.includes(person.handle);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-6 sm:pb-14 sm:pt-14">
      <header className="space-y-2">
        <h1 className="font-verse text-3xl font-bold">{person.displayName}</h1>
        <p dir="ltr" className="text-start text-ink-soft">
          @{person.handle}
        </p>
        {person.bio ? <p className="max-w-[62ch]">{person.bio}</p> : null}
        <p className="text-sm text-ink-soft">{formatCount(posts.length, POST_FORMS)}</p>
        {sample ? <p className="text-sm text-gilt">ملف تجريبي ضمن النسخة المحلية.</p> : null}
        <div className="flex flex-wrap gap-3 pt-2">
          {own ? (
            <>
              <Link href="/settings/" className={buttonClass('secondary')}>
                عدّل ملفك
              </Link>
              <Link href="/my-library/" className={buttonClass('secondary')}>
                مكتبتي
              </Link>
            </>
          ) : state.profile ? (
            <Button
              variant={following ? 'secondary' : 'primary'}
              aria-pressed={following}
              onClick={() =>
                updateState((current) => ({
                  ...current,
                  follows: toggle(current.follows, person.handle),
                }))
              }
            >
              {following ? 'تتابعه' : 'تابع'}
            </Button>
          ) : null}
        </div>
        {own ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <RankBadge rating={state.career.rating} showRating size="md" />
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-ink-soft">سجالات</dt>
                <dd className="font-semibold tabular-nums">{formatInteger(state.career.played)}</dd>
              </div>
              <div>
                <dt className="text-ink-soft">فوز</dt>
                <dd className="font-semibold tabular-nums">{formatInteger(state.career.wins)}</dd>
              </div>
              <div>
                <dt className="text-ink-soft">خبرة</dt>
                <dd className="font-semibold tabular-nums">{formatInteger(state.career.xp)}</dd>
              </div>
            </dl>
            {(() => {
              const keys = unlockedAchievementKeys({
                wins: state.career.wins,
                rankedPlayed: 0,
                bestStreak: state.career.bestStreak,
                peakRating: state.career.rating,
              });
              if (keys.length === 0) return null;
              return (
                <ul className="flex flex-wrap gap-2" aria-label="الأوسمة">
                  {keys.map((key) => {
                    const def = ACHIEVEMENT_MAP.get(key);
                    if (!def) return null;
                    return (
                      <li
                        key={key}
                        title={def.descriptionAr}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gilt/40 bg-gilt/10 px-3 py-1 text-xs font-medium text-ink"
                      >
                        <UiIcon name="medal" size="xs" />
                        <span>{def.titleAr}</span>
                      </li>
                    );
                  })}
                </ul>
              );
            })()}
          </div>
        ) : null}
      </header>
      <div className="mt-8 divide-y divide-line border-t border-line">
        {posts.length === 0 ? (
          <p className="py-10 text-center text-ink-soft">لا منشورات بعد.</p>
        ) : (
          posts.map((post) => <PostCard key={post.id} post={post} library={library} />)
        )}
      </div>
    </div>
  );
}
