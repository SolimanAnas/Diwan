import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { FollowButton } from '@/components/follow-button';
import { PostCard } from '@/components/post-card';
import { ProfileMenu } from '@/components/profile-menu';
import { Glyph } from '@/components/glyph';
import { RankBadge } from '@/components/rank-badge';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { getDb } from '@/lib/db';
import { getPlayerDuelCareer } from '@/lib/duels/career';
import { MODE_LABELS } from '@/lib/duels/shared';
import { decodeCursor } from '@/lib/feed-cursor';
import {
  FOLLOWER_FORMS,
  formatCount,
  formatDate,
  formatInteger,
  formatMonthYear,
  POST_FORMS,
} from '@/lib/format';
import { getProfilePosts, getRelationship, type ProfileTab } from '@/lib/posts';
import { handleSchema } from '@/lib/profile-rules';
import { getTaste } from '@/lib/taste';
import { getViewer } from '@/lib/viewer';

const getProfile = cache(async (rawHandle: string) => {
  let decoded = rawHandle;
  try {
    decoded = decodeURIComponent(rawHandle);
  } catch {
    return null;
  }
  const parsed = handleSchema.safeParse(decoded);
  if (!parsed.success) return null;
  const [profile] = await getDb()
    .select({
      userId: schema.profiles.userId,
      handle: schema.profiles.handle,
      displayName: schema.profiles.displayName,
      bio: schema.profiles.bio,
      createdAt: schema.profiles.createdAt,
    })
    .from(schema.profiles)
    .where(eq(schema.profiles.handle, parsed.data))
    .limit(1);
  return profile ?? null;
});

export async function generateMetadata({ params }: PageProps<'/u/[handle]'>): Promise<Metadata> {
  const profile = await getProfile((await params).handle);
  if (!profile) return { title: 'ملف غير موجود' };
  return {
    title: profile.displayName,
    description: profile.bio ?? undefined,
  };
}

export default async function ProfilePage({ params, searchParams }: PageProps<'/u/[handle]'>) {
  const profile = await getProfile((await params).handle);
  if (!profile) notFound();
  const query = await searchParams;

  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const isOwner = viewerId === profile.userId;
  const tab: ProfileTab | 'duels' =
    query.tab === 'original' || query.tab === 'recitations' || query.tab === 'duels'
      ? query.tab
      : 'all';
  const cursor = decodeCursor(typeof query.cursor === 'string' ? query.cursor : null);

  const [relationship, taste, career] = await Promise.all([
    getRelationship(profile.userId, viewerId),
    getTaste(profile.userId),
    getPlayerDuelCareer(profile.userId, viewerId),
  ]);
  const hidden = relationship.viewerBlocked || relationship.blockedViewer;
  const feed =
    hidden || tab === 'duels'
      ? { posts: [], nextCursor: null }
      : await getProfilePosts(profile.userId, viewerId, cursor, tab);
  const initial = [...profile.displayName.trim()][0] ?? '؟';
  const base = `/u/${profile.handle}`;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 items-center border-b-2 px-1 ${
      active
        ? 'border-ink font-semibold text-ink'
        : 'border-transparent text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <section className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <span
          aria-hidden="true"
          className="grid size-20 shrink-0 place-items-center rounded-full bg-action font-verse text-4xl leading-none text-on-action"
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-verse text-3xl font-bold leading-[1.5] sm:text-4xl">
              {profile.displayName}
            </h1>
            {!hidden && career.totalDuels > 0 ? (
              <RankBadge rating={career.rating} showRating size="sm" />
            ) : null}
          </div>
          <div className="space-y-0.5 text-ink-soft">
            <p>
              <bdi dir="ltr">@{profile.handle}</bdi>
            </p>
            <p>في المجلس منذ {formatMonthYear(profile.createdAt)}</p>
          </div>
          <p className="flex flex-wrap gap-x-4 text-sm">
            <span>
              {relationship.followers === 0
                ? 'لا متابِعين بعد'
                : formatCount(relationship.followers, FOLLOWER_FORMS)}
            </span>
            <span className="text-ink-soft">يتابع {formatInteger(relationship.following)}</span>
            <span className="text-ink-soft">
              {relationship.posts === 0
                ? 'لا منشورات'
                : formatCount(relationship.posts, POST_FORMS)}
            </span>
          </p>
          {profile.bio ? (
            <p className="max-w-[60ch] whitespace-pre-line pt-2 text-lg">{profile.bio}</p>
          ) : isOwner ? (
            <p className="pt-2 text-ink-soft">لم تكتب نبذة بعد. أضف سطرًا عن ذائقتك الشعرية.</p>
          ) : null}

          {taste.favoritePoets.length > 0 || taste.interests.length > 0 ? (
            <dl className="space-y-2 pt-2 text-sm">
              {taste.favoritePoets.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <dt className="text-ink-soft">شعراؤه:</dt>
                  {taste.favoritePoets.map((poet) => (
                    <dd key={poet.slug}>
                      <Link
                        href={`/poets/${poet.slug}`}
                        className="inline-flex min-h-8 items-center rounded-full border border-line bg-surface px-3 hover:border-ink-soft"
                      >
                        {poet.nameAr}
                      </Link>
                    </dd>
                  ))}
                </div>
              ) : null}
              {taste.interests.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <dt className="text-ink-soft">يحب:</dt>
                  {taste.interests.map((theme) => (
                    <dd
                      key={theme.slug}
                      className="inline-flex min-h-8 items-center rounded-full border border-line px-3"
                    >
                      {theme.nameAr}
                    </dd>
                  ))}
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>
        <div className="flex items-start gap-2 self-start">
          {isOwner ? (
            <ButtonLink href="/settings" variant="secondary">
              عدّل ملفك
            </ButtonLink>
          ) : viewer?.profile ? (
            <>
              {!hidden ? (
                <FollowButton
                  userId={profile.userId}
                  initiallyFollowing={relationship.viewerFollows}
                />
              ) : null}
              <ProfileMenu userId={profile.userId} blocked={relationship.viewerBlocked} />
            </>
          ) : null}
        </div>
      </section>

      {hidden ? (
        <p className="mt-10 rounded-(--radius-sheet) border border-line bg-surface p-5 text-ink-soft">
          {relationship.viewerBlocked
            ? 'حظرت هذا الحساب، فلا ترى منشوراته ولا يرى منشوراتك. تستطيع إلغاء الحظر من القائمة.'
            : 'لا يمكنك رؤية منشورات هذا الحساب.'}
        </p>
      ) : (
        <section aria-label="المنشورات" className="mt-10">
          <nav aria-label="أقسام الملف" className="flex gap-6 border-b border-line">
            <Link
              href={base}
              aria-current={tab === 'all' ? 'page' : undefined}
              className={tabClass(tab === 'all')}
            >
              المنشورات
            </Link>
            <Link
              href={`${base}?tab=original`}
              aria-current={tab === 'original' ? 'page' : undefined}
              className={tabClass(tab === 'original')}
            >
              من نظمه
            </Link>
            <Link
              href={`${base}?tab=recitations`}
              aria-current={tab === 'recitations' ? 'page' : undefined}
              className={tabClass(tab === 'recitations')}
            >
              إلقاءات
            </Link>
            <Link
              href={`${base}?tab=duels`}
              aria-current={tab === 'duels' ? 'page' : undefined}
              className={tabClass(tab === 'duels')}
            >
              سجالات
            </Link>
          </nav>
          {tab === 'duels' ? (
            <div className="mt-6 space-y-6">
              <div className="manuscript-frame p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <RankBadge rating={career.rating} showRating size="md" />
                    <span className="text-xs text-ink-soft tabular-nums">
                      أعلى تصنيف: {formatInteger(career.peakRating)}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gilt tabular-nums">
                    <Glyph name="levels" className="size-7" />
                    {formatInteger(career.xp)} XP
                  </span>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line/70 pt-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-ink-soft">
                      <Glyph name="challenges" className="size-6" />
                      السجالات
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {formatInteger(career.totalDuels)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-soft">ف / خ / ت</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatInteger(career.wins)} / {formatInteger(career.losses)} /{' '}
                      {formatInteger(career.draws)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-soft">نسبة الفوز</dt>
                    <dd className="font-semibold tabular-nums">{formatInteger(career.winRate)}٪</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-ink-soft">
                      <Glyph name="streak" className="size-6" />
                      أفضل سلسلة
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {formatInteger(career.bestStreak)}
                    </dd>
                  </div>
                </dl>

                {career.favoriteMode ? (
                  <p className="mt-3 text-xs text-ink-soft">
                    النمط المفضّل:{' '}
                    <span className="font-medium text-ink">{MODE_LABELS[career.favoriteMode]}</span>
                  </p>
                ) : null}

                {career.achievements.length > 0 ? (
                  <div className="mt-4 border-t border-line/70 pt-4">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <Glyph name="achievements" className="size-8" />
                      الإنجازات
                    </h3>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {career.achievements.map((ach) => (
                        <li
                          key={ach.key}
                          title={ach.descriptionAr}
                          className="inline-flex items-center gap-1.5 rounded-full border border-gilt/40 bg-gilt/10 px-3 py-1 text-xs font-medium text-ink"
                        >
                          <span aria-hidden="true" className="size-1.5 rotate-45 bg-rubric" />
                          <span>{ach.titleAr}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              {career.recentDuels.length === 0 ? (
                <p className="text-ink-soft">
                  {isOwner ? 'لم تُكمل أي سجال بعد.' : 'لا سجالات مكتملة هنا بعد.'}
                </p>
              ) : (
                <ul className="divide-y divide-line border-y border-line">
                  {career.recentDuels.map((duel) => {
                    const rowContent = (
                      <>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">مع {duel.opponentName}</span>
                          <span className="block text-sm text-ink-soft">
                            {MODE_LABELS[duel.mode]}
                            {duel.isRanked ? ' · مُصنّف' : ' · ودّي'}
                            {duel.endedAt ? ` · ${formatDate(duel.endedAt)}` : ''}
                          </span>
                        </span>
                        <span className="shrink-0 text-end">
                          <span className="block text-sm text-ink-soft">
                            {duel.result === 'won'
                              ? 'فاز'
                              : duel.result === 'draw'
                                ? 'تعادل'
                                : duel.result === 'abandoned'
                                  ? 'انسحب'
                                  : 'خسر'}
                          </span>
                          <span className="block text-xs font-medium tabular-nums">
                            {duel.isRanked && duel.ratingDelta !== null
                              ? duel.ratingDelta > 0
                                ? `+${formatInteger(duel.ratingDelta)}`
                                : formatInteger(duel.ratingDelta)
                              : `+${formatInteger(duel.xpEarned ?? 0)} XP`}
                          </span>
                        </span>
                      </>
                    );

                    return (
                      <li key={duel.id}>
                        {duel.recapVisible ? (
                          <Link
                            href={`/duels/${duel.id}/recap`}
                            className="flex min-h-16 items-center justify-between gap-4 py-3 transition-colors hover:bg-surface"
                          >
                            {rowContent}
                          </Link>
                        ) : (
                          <div className="flex min-h-16 items-center justify-between gap-4 py-3">
                            {rowContent}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : feed.posts.length === 0 ? (
            <p className="mt-8 text-ink-soft">
              {isOwner ? (
                <>
                  {tab === 'recitations'
                    ? 'لم تنشر إلقاءً بعد.'
                    : `لم تنشر شيئًا ${tab === 'original' ? 'من نظمك ' : ''}بعد.`}{' '}
                  <Link
                    href={
                      tab === 'original'
                        ? '/compose?kind=original'
                        : tab === 'recitations'
                          ? '/compose?recite=1'
                          : '/compose'
                    }
                    className="text-ink underline underline-offset-4"
                  >
                    انشر الآن
                  </Link>
                </>
              ) : (
                'لا منشورات هنا بعد.'
              )}
            </p>
          ) : (
            <div className="divide-y divide-line">
              {feed.posts.map((post) => (
                <PostCard key={post.id} post={post} signedIn={Boolean(viewer?.profile)} />
              ))}
            </div>
          )}
          {feed.nextCursor ? (
            <div className="mt-6 flex justify-center">
              <Link
                href={`${base}?${new URLSearchParams({ ...(tab !== 'all' ? { tab } : {}), cursor: feed.nextCursor }).toString()}`}
                className={buttonClass('secondary')}
              >
                منشورات أقدم
              </Link>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
