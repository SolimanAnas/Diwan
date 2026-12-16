import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AvatarFrame, FrameBadge } from '@/components/avatar-frame';
import { FollowButton } from '@/components/follow-button';
import { FeedList } from '@/components/feed-list';
import { ProfileAvatar, ProfileAvatarPicker } from '@/components/profile-avatar';
import { ProfileCover } from '@/components/profile-cover';
import { ProfileMenu } from '@/components/profile-menu';
import { Glyph } from '@/components/glyph';
import { RankBadge } from '@/components/rank-badge';
import { getDb } from '@/lib/db';
import { getPlayerDuelCareer } from '@/lib/duels/career';
import { MODE_LABELS } from '@/lib/duels/shared';
import { decodeCursor } from '@/lib/feed-cursor';
import { formatDate, formatInteger, formatMonthYear } from '@/lib/format';
import { FRAME_MAP, isFrameKey } from '@/lib/frames';
import { getEarnedFrames, syncFramesQuietly } from '@/lib/frames-server';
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
      coverUpdatedAt: schema.profiles.coverUpdatedAt,
      frameKey: schema.profiles.frameKey,
      gender: schema.profiles.gender,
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

  // Visiting one's own profile also catches up frames earned since the last action.
  if (isOwner) await syncFramesQuietly(profile.userId);
  const [relationship, taste, career, earnedFrames] = await Promise.all([
    getRelationship(profile.userId, viewerId),
    getTaste(profile.userId),
    getPlayerDuelCareer(profile.userId, viewerId),
    getEarnedFrames(profile.userId),
  ]);
  const wornFrame =
    isFrameKey(profile.frameKey) && earnedFrames.some((f) => f.key === profile.frameKey)
      ? profile.frameKey
      : null;
  const hidden = relationship.viewerBlocked || relationship.blockedViewer;
  const feed =
    hidden || tab === 'duels'
      ? { posts: [], nextCursor: null }
      : await getProfilePosts(profile.userId, viewerId, cursor, tab);
  const avatarUrl = profile.avatarUpdatedAt
    ? `/api/avatars/${profile.userId}?v=${profile.avatarUpdatedAt.getTime()}`
    : null;
  const coverUrl =
    profile.coverUpdatedAt && !hidden
      ? `/api/covers/${profile.userId}?v=${profile.coverUpdatedAt.getTime()}`
      : null;
  const base = `/u/${profile.handle}`;

  const tabClass = (active: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-1 text-sm transition-colors sm:text-base ${
      active
        ? 'border-ink font-semibold text-ink'
        : 'border-transparent text-ink-soft hover:text-ink'
    }`;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6 sm:py-8">
      <section className="manuscript-frame p-4 sm:p-6">
        <ProfileCover
          displayName={profile.displayName}
          initialCoverUrl={coverUrl}
          editable={isOwner}
        />
        <div className="flex flex-wrap items-start gap-3.5 sm:flex-nowrap sm:gap-5">
          {isOwner ? (
            <ProfileAvatarPicker
              displayName={profile.displayName}
              initialAvatarUrl={avatarUrl}
              frame={wornFrame}
              compact
            />
          ) : (
            <span className="inline-block shrink-0 [--avatar-size:4rem] sm:[--avatar-size:5rem]">
              <AvatarFrame frame={wornFrame} avatarPx={80} reserve>
                <ProfileAvatar
                  displayName={profile.displayName}
                  avatarUrl={avatarUrl}
                  sizeClass="size-16 sm:size-20 text-3xl"
                  className={wornFrame ? '' : 'ring-2 ring-paper'}
                />
              </AvatarFrame>
            </span>
          )}

          <div className="min-w-0 flex-1 basis-40">
            <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-2.5">
              <div className="min-w-0 flex-1 basis-40">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-verse text-xl font-bold leading-snug wrap-anywhere sm:text-2xl">
                    <bdi>{profile.displayName}</bdi>
                  </h1>
                  {!hidden && career.totalDuels > 0 ? (
                    <RankBadge rating={career.rating} showRating size="sm" />
                  ) : null}
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-soft sm:text-sm">
                  <bdi dir="ltr" className="min-w-0 wrap-anywhere">
                    @{profile.handle}
                  </bdi>
                  <span aria-hidden="true">·</span>
                  <span>منذ {formatMonthYear(profile.createdAt)}</span>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {isOwner ? (
                  <Link
                    href="/settings"
                    className="inline-flex min-h-9 items-center rounded-full border border-line bg-paper px-3 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:border-ink-soft sm:px-3.5 sm:text-sm"
                  >
                    عدّل ملفك
                  </Link>
                ) : viewer?.profile ? (
                  <>
                    {!hidden ? (
                      <FollowButton
                        userId={profile.userId}
                        initiallyFollowing={relationship.viewerFollows}
                        feminine={profile.gender === 'female'}
                      />
                    ) : null}
                    {!hidden && !relationship.viewerBlocked ? (
                      <Link
                        href={`/duels/challenge/${profile.handle}`}
                        className="inline-flex min-h-9 items-center rounded-full border border-line bg-paper px-3 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:border-ink-soft sm:px-3.5 sm:text-sm"
                      >
                        تحدَّ
                      </Link>
                    ) : null}
                    <ProfileMenu
                      userId={profile.userId}
                      blocked={relationship.viewerBlocked}
                      muted={relationship.viewerMuted}
                    />
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <dl
          className={`mt-4 grid border-y border-line/70 py-2.5 text-center ${
            !hidden && career.totalDuels > 0 ? 'grid-cols-4' : 'grid-cols-3'
          } divide-x divide-x-reverse divide-line/70`}
        >
          <div className="px-2">
            <dt className="text-[11px] text-ink-soft sm:text-xs">المتابِعون</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums sm:text-base">
              {formatInteger(relationship.followers)}
            </dd>
          </div>
          <div className="px-2">
            <dt className="text-[11px] text-ink-soft sm:text-xs">يتابع</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums sm:text-base">
              {formatInteger(relationship.following)}
            </dd>
          </div>
          <div className="px-2">
            <dt className="text-[11px] text-ink-soft sm:text-xs">المنشورات</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums sm:text-base">
              {formatInteger(relationship.posts)}
            </dd>
          </div>
          {!hidden && career.totalDuels > 0 ? (
            <div className="px-2">
              <dt className="text-[11px] text-ink-soft sm:text-xs">التصنيف</dt>
              <dd className="mt-0.5 text-sm font-semibold text-gilt tabular-nums sm:text-base">
                {formatInteger(career.rating)}
              </dd>
            </div>
          ) : null}
        </dl>

        {profile.bio ? (
          <p className="mt-3.5 max-w-[60ch] whitespace-pre-line text-sm leading-relaxed text-ink sm:text-base">
            {profile.bio}
          </p>
        ) : isOwner ? (
          <p className="mt-3.5 text-sm text-ink-soft">
            لم تكتب نبذة بعد.{' '}
            <Link
              href="/settings#settings-profile"
              className="font-medium text-rubric underline decoration-rubric/40 underline-offset-4 hover:text-ink"
            >
              أضف سطرًا عن ذائقتك الشعرية
            </Link>
          </p>
        ) : null}

        {taste.favoritePoets.length > 0 || taste.interests.length > 0 ? (
          <dl className="mt-3.5 space-y-2 text-xs sm:text-sm">
            {taste.favoritePoets.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <dt className="text-ink-soft">شعراؤه:</dt>
                {taste.favoritePoets.map((poet) => (
                  <dd key={poet.slug}>
                    <Link
                      href={`/poets/${poet.slug}`}
                      className="inline-flex min-h-7 items-center rounded-full border border-line bg-paper px-2.5 transition-colors hover:border-ink-soft"
                    >
                      {poet.nameAr}
                    </Link>
                  </dd>
                ))}
              </div>
            ) : null}
            {taste.interests.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <dt className="text-ink-soft">يحب:</dt>
                {taste.interests.map((theme) => (
                  <dd
                    key={theme.slug}
                    className="inline-flex min-h-7 items-center rounded-full border border-line bg-paper px-2.5"
                  >
                    {theme.nameAr}
                  </dd>
                ))}
              </div>
            ) : null}
          </dl>
        ) : null}

        {earnedFrames.length > 0 || isOwner ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line/70 pt-3.5">
            <h2 className="text-xs font-semibold sm:text-sm">
              <Link
                href="/badges"
                className="text-ink-soft transition-colors hover:text-ink hover:underline hover:underline-offset-4"
              >
                الأوسمة
              </Link>
            </h2>
            {earnedFrames.length > 0 ? (
              <ul data-testid="profile-frames" className="flex flex-wrap items-center gap-2">
                {earnedFrames.map((frame) => (
                  <li
                    key={frame.key}
                    title={FRAME_MAP.get(frame.key)!.ruleAr}
                    className="inline-flex items-center gap-1 rounded-full border border-gilt/40 bg-gilt/10 py-0.5 ps-0.5 pe-2.5 text-xs font-medium"
                  >
                    <FrameBadge frame={frame.key} sizeClass="size-7" />
                    {FRAME_MAP.get(frame.key)!.titleAr}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-xs text-ink-soft sm:text-sm">لا أوسمة بعد.</span>
            )}
            {isOwner ? (
              <Link
                href="/badges"
                className="ms-auto text-xs font-medium text-rubric underline decoration-rubric/40 underline-offset-4 hover:text-ink sm:text-sm"
              >
                كل الأوسمة
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>

      {hidden ? (
        <p className="mt-6 rounded-(--radius-sheet) border border-line bg-surface p-5 text-ink-soft">
          {relationship.viewerBlocked
            ? 'حظرت هذا الحساب، فلا ترى منشوراته ولا يرى منشوراتك. تستطيع إلغاء الحظر من القائمة.'
            : 'لا يمكنك رؤية منشورات هذا الحساب.'}
        </p>
      ) : (
        <section aria-label="المنشورات" className="mt-6">
          {relationship.viewerMuted ? (
            <p className="mb-4 rounded-(--radius-sheet) border border-line bg-surface p-4 text-sm text-ink-soft">
              كتمت هذا الحساب، فلا تظهر منشوراته في المجلس ولا تصلك إشعاراته، ولا يعلم بذلك. تستطيع
              إلغاء الكتم من القائمة.
            </p>
          ) : null}
          <nav
            aria-label="أقسام الملف"
            className="flex flex-nowrap gap-5 overflow-x-auto border-b border-line"
          >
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
            isOwner && tab === 'all' ? (
              <div className="manuscript-frame mt-5 p-5">
                <p className="font-verse text-lg font-bold text-ink">ابدأ بناء ملفك الأدبي</p>
                <p className="mt-1 text-sm text-ink-soft">
                  أكمل حضورك في المجلس وشارك القراء ما تحب من الشعر:
                </p>
                <ul className="mt-4 grid grid-cols-1 gap-2.5 text-sm wrap-anywhere sm:grid-cols-2">
                  {!avatarUrl ? (
                    <li>
                      <Link
                        href="/settings#settings-profile"
                        className="flex items-center justify-between rounded-xl border border-line bg-paper px-3.5 py-2.5 transition-colors hover:border-ink-soft"
                      >
                        <span>أضف صورة لملفك</span>
                        <span className="text-xs text-rubric">من الإعدادات</span>
                      </Link>
                    </li>
                  ) : null}
                  {!profile.bio ? (
                    <li>
                      <Link
                        href="/settings#settings-profile"
                        className="flex items-center justify-between rounded-xl border border-line bg-paper px-3.5 py-2.5 transition-colors hover:border-ink-soft"
                      >
                        <span>اكتب نبذة عن ذائقتك</span>
                        <span className="text-xs text-rubric">تعديل</span>
                      </Link>
                    </li>
                  ) : null}
                  <li>
                    <Link
                      href="/library"
                      className="flex items-center justify-between rounded-xl border border-line bg-paper px-3.5 py-2.5 transition-colors hover:border-ink-soft"
                    >
                      <span>احفظ أبياتك المفضلة</span>
                      <span className="text-xs text-rubric">المكتبة</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/compose"
                      className="flex items-center justify-between rounded-xl border border-line bg-paper px-3.5 py-2.5 font-medium transition-colors hover:border-ink-soft"
                    >
                      <span>انشر بيتك أو خاطرتك الأولى</span>
                      <span className="text-xs text-rubric">انشر الآن</span>
                    </Link>
                  </li>
                </ul>
              </div>
            ) : (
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
            )
          ) : (
            <FeedList
              key={`${tab}:${cursor?.id ?? ''}:${feed.posts[0]?.id ?? ''}`}
              source={{ type: 'profile', handle: profile.handle, tab }}
              initialPosts={feed.posts}
              initialCursor={feed.nextCursor}
              olderHref={`${base}?${tab !== 'all' ? `tab=${tab}&` : ''}cursor={cursor}`}
              signedIn={Boolean(viewer?.profile)}
              canModerate={viewer?.user.role === 'admin'}
              framed={false}
              className="divide-y divide-line"
            />
          )}
        </section>
      )}
    </div>
  );
}
