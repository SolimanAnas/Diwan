import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { FollowButton } from '@/components/follow-button';
import { PostCard } from '@/components/post-card';
import { ProfileAvatar, ProfileAvatarPicker } from '@/components/profile-avatar';
import { ProfileMenu } from '@/components/profile-menu';
import { Glyph } from '@/components/glyph';
import { RankBadge } from '@/components/rank-badge';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { getDb } from '@/lib/db';
import { getPlayerDuelCareer } from '@/lib/duels/career';
import { MODE_LABELS } from '@/lib/duels/shared';
import { decodeCursor } from '@/lib/feed-cursor';
import { formatDate, formatInteger, formatMonthYear } from '@/lib/format';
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
      avatarUpdatedAt: schema.profiles.avatarUpdatedAt,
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
  const avatarUrl = profile.avatarUpdatedAt
    ? `/api/avatars/${profile.userId}?v=${profile.avatarUpdatedAt.getTime()}`
    : null;
  const base = `/u/${profile.handle}`;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center border-b-2 px-1 transition-colors ${
      active
        ? 'border-ink font-semibold text-ink'
        : 'border-transparent text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-12">
      <section className="manuscript-frame overflow-hidden">
        <div
          aria-hidden="true"
          className="h-20 border-b border-line/60 bg-gradient-to-l from-gilt/15 via-surface to-action/10 sm:h-24"
        />
        <div className="px-4 pb-6 sm:px-6">
          <div className="-mt-11 flex items-end justify-between gap-4 sm:-mt-12">
            {isOwner ? (
              <ProfileAvatarPicker
                displayName={profile.displayName}
                initialAvatarUrl={avatarUrl}
                compact
              />
            ) : (
              <ProfileAvatar
                displayName={profile.displayName}
                avatarUrl={avatarUrl}
                sizeClass="size-22 sm:size-24 text-4xl"
                className="ring-4 ring-paper shadow-sm"
              />
            )}
            <div className="flex items-center gap-2 pt-14 sm:pt-15">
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
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-verse text-2xl font-bold leading-[1.4] sm:text-3xl">
                {profile.displayName}
              </h1>
              {!hidden && career.totalDuels > 0 ? (
                <RankBadge rating={career.rating} showRating size="sm" />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
              <span>
                <bdi dir="ltr">@{profile.handle}</bdi>
              </span>
              <span aria-hidden="true">·</span>
              <span>في المجلس منذ {formatMonthYear(profile.createdAt)}</span>
            </div>

            {profile.bio ? (
              <p className="max-w-[60ch] whitespace-pre-line pt-1 text-base leading-relaxed text-ink">
                {profile.bio}
              </p>
            ) : isOwner ? (
              <p className="pt-1 text-sm text-ink-soft">
                لم تكتب نبذة بعد.{' '}
                <Link
                  href="/settings#settings-profile"
                  className="font-medium text-rubric underline decoration-rubric/40 underline-offset-4 hover:text-ink"
                >
                  أضف سطرًا عن ذائقتك الشعرية
                </Link>
              </p>
            ) : null}
          </div>

          <dl
            className={`mt-5 grid border-y border-line/70 py-3 text-center ${
              !hidden && career.totalDuels > 0 ? 'grid-cols-4' : 'grid-cols-3'
            } divide-x divide-x-reverse divide-line/70`}
          >
            <div className="px-2">
              <dt className="text-xs text-ink-soft">المتابِعون</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">
                {formatInteger(relationship.followers)}
              </dd>
            </div>
            <div className="px-2">
              <dt className="text-xs text-ink-soft">يتابع</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">
                {formatInteger(relationship.following)}
              </dd>
            </div>
            <div className="px-2">
              <dt className="text-xs text-ink-soft">المنشورات</dt>
              <dd className="mt-0.5 text-base font-semibold tabular-nums">
                {formatInteger(relationship.posts)}
              </dd>
            </div>
            {!hidden && career.totalDuels > 0 ? (
              <div className="px-2">
                <dt className="text-xs text-ink-soft">التصنيف</dt>
                <dd className="mt-0.5 text-base font-semibold text-gilt tabular-nums">
                  {formatInteger(career.rating)}
                </dd>
              </div>
            ) : null}
          </dl>

          {taste.favoritePoets.length > 0 || taste.interests.length > 0 ? (
            <dl className="mt-4 space-y-2 text-sm">
              {taste.favoritePoets.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <dt className="text-ink-soft">شعراؤه:</dt>
                  {taste.favoritePoets.map((poet) => (
                    <dd key={poet.slug}>
                      <Link
                        href={`/poets/${poet.slug}`}
                        className="inline-flex min-h-8 items-center rounded-full border border-line bg-paper px-3 transition-colors hover:border-ink-soft"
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
                      className="inline-flex min-h-8 items-center rounded-full border border-line bg-paper px-3"
                    >
                      {theme.nameAr}
                    </dd>
                  ))}
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>
      </section>

      {hidden ? (
        <p className="mt-8 rounded-(--radius-sheet) border border-line bg-surface p-5 text-ink-soft">
          {relationship.viewerBlocked
            ? 'حظرت هذا الحساب، فلا ترى منشوراته ولا يرى منشوراتك. تستطيع إلغاء الحظر من القائمة.'
            : 'لا يمكنك رؤية منشورات هذا الحساب.'}
        </p>
      ) : (
        <section aria-label="المنشورات" className="mt-8">
          <nav aria-label="أقسام الملف" className="flex gap-6 overflow-x-auto border-b border-line">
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
