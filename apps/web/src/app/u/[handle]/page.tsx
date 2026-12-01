import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { FollowButton } from '@/components/follow-button';
import { PostCard } from '@/components/post-card';
import { ProfileMenu } from '@/components/profile-menu';
import { ButtonLink, buttonClass } from '@/components/ui/button';
import { getDb } from '@/lib/db';
import { decodeCursor } from '@/lib/feed-cursor';
import {
  FOLLOWER_FORMS,
  formatCount,
  formatDate,
  formatInteger,
  formatMonthYear,
  POST_FORMS,
} from '@/lib/format';
import { listPublicRecaps } from '@/lib/duels/recap';
import { getProfilePosts, getRelationship, type ProfileTab } from '@/lib/posts';
import { handleSchema } from '@/lib/profile-rules';
import { getTaste } from '@/lib/taste';
import { getViewer } from '@/lib/viewer';

const getProfile = cache(async (rawHandle: string) => {
  const parsed = handleSchema.safeParse(decodeURIComponent(rawHandle));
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

  const [relationship, taste] = await Promise.all([
    getRelationship(profile.userId, viewerId),
    getTaste(profile.userId),
  ]);
  const hidden = relationship.viewerBlocked || relationship.blockedViewer;
  const feed =
    hidden || tab === 'duels'
      ? { posts: [], nextCursor: null }
      : await getProfilePosts(profile.userId, viewerId, cursor, tab);
  const recaps = !hidden && tab === 'duels' ? await listPublicRecaps(profile.userId) : [];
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
          <h1 className="font-verse text-3xl font-bold leading-[1.5] sm:text-4xl">
            {profile.displayName}
          </h1>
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
            recaps.length === 0 ? (
              <p className="mt-8 text-ink-soft">
                {isOwner
                  ? 'لا ملخصات منشورة بعد. تنشر ملخص السجال من صفحته بعد انتهائه، بموافقة خصمك.'
                  : 'لا سجالات منشورة هنا بعد.'}
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-line">
                {recaps.map((recap) => (
                  <li key={recap.id}>
                    <Link
                      href={`/duels/${recap.id}/recap`}
                      className="flex min-h-16 items-center justify-between gap-4 py-3 hover:bg-surface"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">مع {recap.opponentName}</span>
                        {recap.endedAt ? (
                          <span className="block text-sm text-ink-soft">
                            {formatDate(recap.endedAt)}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-end">
                        <span className="block text-sm text-ink-soft">
                          {recap.result === 'won'
                            ? 'فاز'
                            : recap.result === 'draw'
                              ? 'تعادل'
                              : recap.result === 'abandoned'
                                ? 'انسحب'
                                : 'خسر'}
                        </span>
                        <span className="block font-medium tabular-nums">
                          {formatInteger(recap.myScore)} – {formatInteger(recap.theirScore)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )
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
