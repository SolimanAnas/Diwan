import { schema } from '@workspace/db';
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Poetry } from '@/components/poetry';
import { Verse } from '@/components/verse';
import { getDb } from '@/lib/db';
import { formatCount, formatDate, REPORT_FORMS } from '@/lib/format';
import { CORPUS_REPORT_REASONS, SOCIAL_REPORT_REASONS } from '@/lib/report-rules';
import { requireModerator } from '@/lib/viewer';
import { RestoreHiddenPost } from './restore-hidden-post';
import { ReaderActions } from './reader-actions';
import { RefreshLibrary } from './refresh-library';
import { ReviewActions } from './review-actions';

export const metadata: Metadata = { title: 'المراجعة', robots: { index: false } };

const REASON_LABELS: Record<string, string> = {
  ...Object.fromEntries(SOCIAL_REPORT_REASONS.map((r) => [r.value, r.label])),
  ...Object.fromEntries(CORPUS_REPORT_REASONS.map((r) => [r.value, r.label])),
  harassment: 'إساءة',
  spam: 'إزعاج',
  inappropriate: 'محتوى غير لائق',
};
const STATUS_LABELS: Record<string, string> = {
  open: 'جديد',
  reviewing: 'قيد المراجعة',
  received: 'جديد',
};

async function loadQueue() {
  const db = getDb();
  const { reports, profiles, verses, poems, takedownRequests } = schema;

  const reportRows = await db
    .select({
      id: reports.id,
      targetType: reports.targetType,
      targetId: reports.targetId,
      reason: reports.reason,
      details: reports.details,
      suggestedCorrection: reports.suggestedCorrection,
      referenceUrl: reports.referenceUrl,
      status: reports.status,
      createdAt: reports.createdAt,
      reporterHandle: profiles.handle,
    })
    .from(reports)
    .leftJoin(profiles, eq(profiles.userId, reports.reporterId))
    .where(inArray(reports.status, ['open', 'reviewing']))
    .orderBy(desc(reports.createdAt))
    .limit(100);

  const verseIds = reportRows.filter((r) => r.targetType === 'verse').map((r) => r.targetId);
  const poemIds = reportRows.filter((r) => r.targetType === 'poem').map((r) => r.targetId);
  const postIds = reportRows.filter((r) => r.targetType === 'post').map((r) => r.targetId);
  const profileIds = reportRows.filter((r) => r.targetType === 'profile').map((r) => r.targetId);
  const [postRows, profileRows] = await Promise.all([
    postIds.length
      ? db
          .select({
            id: schema.posts.id,
            kind: schema.posts.kind,
            body: schema.posts.body,
            poetryLines: schema.posts.poetryLines,
            moderationState: schema.posts.moderationState,
            deletedAt: schema.posts.deletedAt,
            authorId: schema.posts.authorId,
            authorHandle: profiles.handle,
          })
          .from(schema.posts)
          .leftJoin(profiles, eq(profiles.userId, schema.posts.authorId))
          .where(inArray(schema.posts.id, postIds))
      : Promise.resolve([]),
    profileIds.length
      ? db
          .select({
            userId: profiles.userId,
            handle: profiles.handle,
            displayName: profiles.displayName,
            bio: profiles.bio,
          })
          .from(profiles)
          .where(inArray(profiles.userId, profileIds))
      : Promise.resolve([]),
  ]);
  const [verseRows, poemRows] = await Promise.all([
    verseIds.length
      ? db
          .select({
            id: verses.id,
            sadr: verses.sadr,
            ajuz: verses.ajuz,
            poemTitle: poems.titleAr,
            poemSlug: poems.slug,
          })
          .from(verses)
          .innerJoin(poems, eq(poems.id, verses.poemId))
          .where(inArray(verses.id, verseIds))
      : Promise.resolve([]),
    poemIds.length
      ? db
          .select({ id: poems.id, titleAr: poems.titleAr, slug: poems.slug })
          .from(poems)
          .where(inArray(poems.id, poemIds))
      : Promise.resolve([]),
  ]);

  // Who can be warned or suspended: ordinary readers behind a post or profile report, and
  // whether they are already suspended.
  const readerIds = [
    ...new Set([...postRows.map((p) => p.authorId), ...profileRows.map((p) => p.userId)]),
  ];
  const [readerRoles, suspensions] = readerIds.length
    ? await Promise.all([
        db
          .select({ id: schema.users.id, role: schema.users.role })
          .from(schema.users)
          .where(inArray(schema.users.id, readerIds)),
        db
          .select({ userId: schema.userSuspensions.userId, until: schema.userSuspensions.until })
          .from(schema.userSuspensions)
          .where(
            and(
              inArray(schema.userSuspensions.userId, readerIds),
              gt(schema.userSuspensions.until, new Date()),
              isNull(schema.userSuspensions.liftedAt),
            ),
          ),
      ])
    : [[], []];
  const ordinary = new Set(readerRoles.filter((r) => r.role === 'user').map((r) => r.id));
  const suspendedUntil = new Map(suspensions.map((x) => [x.userId, x.until.toISOString()]));

  const takedowns = await db
    .select()
    .from(takedownRequests)
    .where(inArray(takedownRequests.status, ['received', 'reviewing']))
    .orderBy(desc(takedownRequests.createdAt))
    .limit(100);

  return {
    reports: reportRows,
    verses: new Map(verseRows.map((v) => [v.id, v])),
    poems: new Map(poemRows.map((p) => [p.id, p])),
    posts: new Map(postRows.map((p) => [p.id, p])),
    profiles: new Map(profileRows.map((p) => [p.userId, p])),
    takedowns,
    ordinary,
    suspendedUntil,
  };
}

const HIDDEN_PAGE_SIZE = 50;

async function loadHiddenPosts(page: number) {
  const { posts, profiles, moderationActions } = schema;
  return getDb()
    .select({
      id: posts.id,
      excerpt: sql<
        string | null
      >`left(coalesce(${posts.body}, ${posts.poetryLines}->0->>'sadr'), 160)`,
      author: profiles.displayName,
      state: posts.moderationState,
      hiddenAt: moderationActions.createdAt,
      reason: moderationActions.reason,
    })
    .from(posts)
    .leftJoin(profiles, eq(profiles.userId, posts.authorId))
    .leftJoin(
      moderationActions,
      and(
        eq(moderationActions.targetId, sql`${posts.id}::text`),
        eq(
          moderationActions.id,
          sql`(
        SELECT recent.id FROM moderation_actions AS recent
        WHERE recent.target_type = 'post' AND recent.target_id = ${posts.id}::text
          AND recent.action IN ('hide', 'remove')
        ORDER BY recent.created_at DESC, recent.id DESC LIMIT 1
      )`,
        ),
      ),
    )
    .where(and(inArray(posts.moderationState, ['hidden', 'removed']), isNull(posts.deletedAt)))
    .orderBy(sql`${moderationActions.createdAt} DESC NULLS LAST`, desc(posts.id))
    .limit(HIDDEN_PAGE_SIZE + 1)
    .offset((page - 1) * HIDDEN_PAGE_SIZE);
}

export default async function ModerationPage({ searchParams }: PageProps<'/moderation'>) {
  const viewer = await requireModerator();
  const isAdmin = viewer.user.role === 'admin';
  const requestedPage = Number((await searchParams).hiddenPage);
  const hiddenPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1_000_000
      ? requestedPage
      : 1;
  const [queue, hidden] = await Promise.all([
    loadQueue(),
    isAdmin ? loadHiddenPosts(hiddenPage) : [],
  ]);
  const moreHidden = hidden.length > HIDDEN_PAGE_SIZE;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 moderation-focus sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold">المراجعة</h1>
      <p className="mt-2 text-ink-soft">
        بلاغات القرّاء وطلبات الإزالة المفتوحة. كل تغيير يُسجَّل في سجل التدقيق مع ملاحظتك.
      </p>

      {isAdmin ? (
        <section
          id="hidden-posts"
          aria-labelledby="hidden-posts-heading"
          className="mt-8 scroll-mt-24"
        >
          <h2 id="hidden-posts-heading" className="font-verse text-2xl font-bold">
            المنشورات المخفية والمُزالة
          </h2>
          {hidden.length ? (
            <ul className="mt-3 divide-y divide-line rounded-(--radius-sheet) border border-line bg-surface">
              {hidden.slice(0, HIDDEN_PAGE_SIZE).map((post) => (
                <li key={post.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div>
                    <p className="text-sm font-semibold">
                      {post.author ?? 'قارئ ديوان'}
                      {post.state === 'removed' ? ' · مُزال' : ' · مخفي'}
                      {post.hiddenAt ? ` · ${formatDate(post.hiddenAt)}` : null}
                    </p>
                    <p className="mt-1 text-sm text-ink">{post.excerpt || 'منشور بلا نص'}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      {post.reason ? `السبب: ${post.reason}` : 'لا يوجد سبب مسجّل'}
                    </p>
                  </div>
                  <RestoreHiddenPost postId={post.id} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">
              {hiddenPage === 1 ? 'لا توجد منشورات مخفية.' : 'لا توجد منشورات مخفية في هذه الصفحة.'}
            </p>
          )}
          {hiddenPage > 1 || moreHidden ? (
            <nav aria-label="صفحات المنشورات المخفية" className="mt-3 flex gap-4 text-sm">
              {hiddenPage > 1 ? (
                <Link
                  href={`/moderation?hiddenPage=${hiddenPage - 1}#hidden-posts`}
                  className="underline underline-offset-4"
                >
                  الصفحة السابقة
                </Link>
              ) : null}
              {moreHidden ? (
                <Link
                  href={`/moderation?hiddenPage=${hiddenPage + 1}#hidden-posts`}
                  className="underline underline-offset-4"
                >
                  الصفحة التالية
                </Link>
              ) : null}
            </nav>
          ) : null}
        </section>
      ) : null}

      {isAdmin ? (
        <section aria-labelledby="refresh-library-heading" className="mt-10">
          <h2 id="refresh-library-heading" className="font-verse text-2xl font-bold">
            صفحات المكتبة
          </h2>
          <p className="mt-2 text-sm text-ink-soft">
            نصوص القصائد والشعراء مرفقة بإصدار الموقع، فتصحيحها يحتاج إصدارًا جديدًا. لحجب قصيدة فورًا
            ألغِ نشرها في قاعدة البيانات ثم حدّث المكتبة هنا، وإلا حُجبت خلال يوم.
          </p>
          <RefreshLibrary />
        </section>
      ) : null}

      <section aria-labelledby="reports-heading" className="mt-10">
        <h2 id="reports-heading" className="font-verse text-2xl font-bold">
          بلاغات عن النصوص{' '}
          <span className="font-sans text-base font-normal text-ink-soft">
            (
            {queue.reports.length === 0
              ? 'لا شيء'
              : formatCount(queue.reports.length, REPORT_FORMS)}
            )
          </span>
        </h2>
        {queue.reports.length === 0 ? (
          <p className="mt-4 text-ink-soft">لا بلاغات مفتوحة.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {queue.reports.map((report) => {
              const verse =
                report.targetType === 'verse' ? queue.verses.get(report.targetId) : undefined;
              const poem =
                report.targetType === 'poem' ? queue.poems.get(report.targetId) : undefined;
              const post =
                report.targetType === 'post' ? queue.posts.get(report.targetId) : undefined;
              const profile =
                report.targetType === 'profile' ? queue.profiles.get(report.targetId) : undefined;
              const readerId = post?.authorId ?? profile?.userId ?? null;
              return (
                <li key={report.id} className="py-6">
                  <p className="flex flex-wrap gap-x-3 text-sm">
                    <span className="font-semibold text-rubric">
                      {REASON_LABELS[report.reason] ?? report.reason}
                    </span>
                    <span className="text-ink-soft">
                      {STATUS_LABELS[report.status] ?? report.status}
                    </span>
                    <span className="text-ink-soft">{formatDate(report.createdAt)}</span>
                    {report.reporterHandle ? (
                      <Link
                        href={`/u/${report.reporterHandle}`}
                        className="text-ink-soft underline"
                      >
                        <bdi dir="ltr">@{report.reporterHandle}</bdi>
                      </Link>
                    ) : null}
                  </p>
                  <div className="mt-3 rounded-(--radius-control) bg-paper p-4">
                    {verse ? (
                      <>
                        <Verse sadr={verse.sadr} ajuz={verse.ajuz} className="verse-compact" />
                        <Link
                          href={`/verses/${verse.id}`}
                          className="mt-2 inline-block text-sm underline"
                        >
                          من «{verse.poemTitle ?? 'القصيدة'}»
                        </Link>
                      </>
                    ) : poem ? (
                      <Link href={`/poems/${poem.slug}`} className="font-verse text-xl underline">
                        {poem.titleAr ?? 'قصيدة'}
                      </Link>
                    ) : post ? (
                      <div className="space-y-2">
                        <p className="text-sm text-ink-soft">
                          منشور{' '}
                          {post.authorHandle ? <bdi dir="ltr">@{post.authorHandle}</bdi> : null}
                          {post.deletedAt
                            ? '، حذفه صاحبه'
                            : post.moderationState !== 'visible'
                              ? `، ${post.moderationState === 'hidden' ? 'مخفي' : 'مُزال'}`
                              : ''}
                        </p>
                        {post.poetryLines ? <Poetry lines={post.poetryLines} compact /> : null}
                        {post.body ? <p className="whitespace-pre-line">{post.body}</p> : null}
                        <Link href={`/posts/${post.id}`} className="inline-block text-sm underline">
                          افتح المنشور
                        </Link>
                      </div>
                    ) : profile ? (
                      <div className="space-y-1">
                        <Link href={`/u/${profile.handle}`} className="font-semibold underline">
                          {profile.displayName} <bdi dir="ltr">@{profile.handle}</bdi>
                        </Link>
                        {profile.bio ? (
                          <p className="whitespace-pre-line text-sm">{profile.bio}</p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-sm text-ink-soft">ما بُلِّغ عنه لم يعد موجودًا.</p>
                    )}
                  </div>
                  <dl className="mt-3 space-y-2 text-sm">
                    {report.suggestedCorrection ? (
                      <div>
                        <dt className="text-ink-soft">التصحيح المقترح</dt>
                        <dd className="whitespace-pre-line">{report.suggestedCorrection}</dd>
                      </div>
                    ) : null}
                    {report.details ? (
                      <div>
                        <dt className="text-ink-soft">التفاصيل</dt>
                        <dd className="whitespace-pre-line">{report.details}</dd>
                      </div>
                    ) : null}
                    {report.referenceUrl ? (
                      <div>
                        <dt className="text-ink-soft">المرجع</dt>
                        <dd>
                          <a
                            href={report.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            dir="ltr"
                            className="break-all underline"
                          >
                            {report.referenceUrl}
                          </a>
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  <ReviewActions
                    kind="report"
                    id={report.id}
                    status={report.status}
                    postState={post && !post.deletedAt ? post.moderationState : undefined}
                  />
                  {readerId && queue.ordinary.has(readerId) ? (
                    <ReaderActions
                      userId={readerId}
                      reportId={report.id}
                      suspendedUntil={queue.suspendedUntil.get(readerId) ?? null}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="takedowns-heading" className="mt-14">
        <h2 id="takedowns-heading" className="font-verse text-2xl font-bold">
          طلبات الإزالة
        </h2>
        {queue.takedowns.length === 0 ? (
          <p className="mt-4 text-ink-soft">لا طلبات مفتوحة.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {queue.takedowns.map((request) => (
              <li key={request.id} className="py-6">
                <p className="flex flex-wrap gap-x-3 text-sm">
                  <span className="font-semibold">{request.claimantName}</span>
                  <bdi dir="ltr" className="text-ink-soft">
                    {request.claimantEmail}
                  </bdi>
                  <span className="text-ink-soft">
                    {request.claimantRelationship === 'agent' ? 'وكيل' : 'صاحب الحق'}
                  </span>
                  <span className="text-ink-soft">
                    {STATUS_LABELS[request.status] ?? request.status}
                  </span>
                  <span className="text-ink-soft">{formatDate(request.createdAt)}</span>
                </p>
                <p className="mt-3 whitespace-pre-line text-sm">{request.workDescription}</p>
                <ul className="mt-2 space-y-1 text-sm" dir="ltr">
                  {request.targetUrls.map((url) => (
                    <li key={url} className="break-all">
                      {url}
                    </li>
                  ))}
                </ul>
                <ReviewActions kind="takedown" id={request.id} status={request.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
