import type { Metadata } from 'next';
import Link from 'next/link';
import { schema } from '@workspace/db';
import { INITIAL_RATING } from '@workspace/duel-engine';
import { eq } from 'drizzle-orm';
import { Avatar } from '@/components/avatar';
import { OfflineSnapshot } from '@/components/offline-snapshot';
import { PageHero } from '@/components/page-hero';
import { RankLevelCard } from '@/components/rank-level-card';
import { getDb } from '@/lib/db';
import { formatInteger, formatRelativeTime } from '@/lib/format';
import { MODE_LABELS } from '@/lib/duels/shared';
import { listMyDuels, type DuelListItem } from '@/lib/duels/view';
import { getViewer } from '@/lib/viewer';
import { getRecognizer } from '@/lib/voice';
import { DuelHub } from './duel-hub';
import { GuestDuel } from './guest-duel';
import { publicMetadata } from '@/lib/seo';

export const metadata: Metadata = publicMetadata({
  path: '/duels',
  title: 'لعبة المساجلة الشعرية',
  description:
    'ابدأ ببيت شعر وأجب ببيت يبدأ بآخر حرف من بيت خصمك. جرّب السجال مع خصم افتراضي دون حساب، أو سجّل الدخول لتتحدّى أصدقاءك.',
});

function statusLine(duel: DuelListItem): string {
  switch (duel.status) {
    case 'lobby':
      return 'بانتظار صديقك';
    case 'active':
      return duel.myTurn ? 'دورك الآن' : 'دور خصمك';
    default:
      if (duel.result === 'won') return 'فزت';
      if (duel.result === 'draw') return 'تعادل';
      if (duel.result === 'abandoned') return 'انسحبت';
      return 'خسرت';
  }
}

function statusTone(duel: DuelListItem): string {
  if (duel.status === 'active' && duel.myTurn) return 'bg-rubric/10 font-semibold text-rubric';
  if (duel.status === 'active' || duel.status === 'lobby') return 'bg-line/50 text-ink-soft';
  if (duel.result === 'won') return 'bg-accent/15 font-semibold text-ink';
  return 'text-ink-soft';
}

function DuelRow({ duel }: { duel: DuelListItem }) {
  return (
    <li>
      <Link
        href={`/duels/${duel.id}`}
        className="flex min-h-16 items-center gap-3 px-1 py-3 transition-colors duration-150 hover:bg-paper/70"
      >
        <Avatar
          displayName={duel.opponentName ?? '؟'}
          avatarUrl={duel.opponentAvatarUrl}
          sizeClass="size-10 text-lg"
          className={duel.opponentIsBot ? '!border-accent/50 !bg-accent/10 !text-ink' : ''}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {duel.opponentName ? `مع ${duel.opponentName}` : 'دعوة لم تُقبل بعد'}
          </span>
          <span className="block truncate text-xs text-ink-soft">
            {MODE_LABELS[duel.mode]} · {formatRelativeTime(duel.updatedAt)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded-full px-2.5 py-0.5 text-xs ${statusTone(duel)}`}>
            {statusLine(duel)}
          </span>
          {duel.status !== 'lobby' ? (
            <span className="text-sm font-semibold tabular-nums">
              {formatInteger(duel.myScore)} – {formatInteger(duel.theirScore)}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

const STEPS = [
  'تُنشد بيتًا بصوتك في دورك، ضمن الوقت المحدّد.',
  'نتحقق من حرفه في المكتبة، ومن مطابقته لقاعدة الحرف.',
  'ما لم نوثّقه يُعرض على خصمك ليقبله أو يعترض عليه، ولا يُحتسب عليك خطأً لمجرد أننا لم نتعرّف عليه.',
];

function DuelBanner() {
  return (
    <PageHero
      src="/brand/duels-banner-v2.webp"
      darkSrc="/brand/duels-banner-dark.webp"
      width={2000}
      height={496}
      quality={92}
      title="السجال"
      tagline="اختبر حصيلتك الشعرية"
      centered
      titleClassName="font-thuluth"
    />
  );
}

export default async function DuelsPage() {
  const viewer = await getViewer();
  if (!viewer?.profile) {
    return (
      <>
        <DuelBanner />
        <div className="mx-auto w-full max-w-2xl px-4 pb-8 pt-2 sm:px-6">
          <GuestDuel
            continueHref={viewer ? '/onboarding?next=%2Fduels' : '/sign-in?next=%2Fduels'}
            mockRecognizer={getRecognizer().isMock}
          />
        </div>
      </>
    );
  }
  const [duels, [stats]] = await Promise.all([
    listMyDuels(viewer.user.id),
    getDb()
      .select({ rating: schema.playerDuelStats.rating, xp: schema.playerDuelStats.xp })
      .from(schema.playerDuelStats)
      .where(eq(schema.playerDuelStats.userId, viewer.user.id))
      .limit(1),
  ]);
  const myRating = stats?.rating ?? INITIAL_RATING;
  const myXp = stats?.xp ?? 0;

  const ongoing = duels.filter((duel) => duel.status === 'active' || duel.status === 'lobby');
  const finished = duels.filter((duel) => duel.status !== 'active' && duel.status !== 'lobby');
  const myTurn = ongoing.filter((duel) => duel.status === 'active' && duel.myTurn);
  const nextTurn = myTurn[0];

  const duelList =
    duels.length === 0 ? null : (
      <section
        id="my-duels"
        aria-labelledby="my-duels-heading"
        className="manuscript-frame mt-6 scroll-mt-20 p-4 sm:p-5"
      >
        <h2 id="my-duels-heading" className="font-brand text-xl font-bold">
          سجالاتك
          <span className="ms-2 font-sans text-sm font-normal text-ink-soft tabular-nums">
            ({formatInteger(duels.length)})
          </span>
        </h2>
        {ongoing.length > 0 ? (
          <>
            <h3 className="mt-3 text-xs font-medium text-ink-soft">جارية</h3>
            <ul className="mt-1 divide-y divide-line/70 border-y border-line/70">
              {ongoing.map((duel) => (
                <DuelRow key={duel.id} duel={duel} />
              ))}
            </ul>
          </>
        ) : null}
        {finished.length > 0 ? (
          <>
            <h3 className="mt-4 text-xs font-medium text-ink-soft">منتهية</h3>
            <ul className="mt-1 divide-y divide-line/70 border-y border-line/70">
              {finished.map((duel) => (
                <DuelRow key={duel.id} duel={duel} />
              ))}
            </ul>
          </>
        ) : null}
      </section>
    );

  return (
    <>
      <OfflineSnapshot
        userId={viewer.user.id}
        snapshotKey="duels"
        data={{
          rating: myRating,
          xp: myXp,
          duels: duels.map((duel) => ({ ...duel, updatedAt: duel.updatedAt.toISOString() })),
        }}
      />
      <DuelBanner />
      <div className="mx-auto w-full max-w-2xl px-4 pb-8 pt-2 sm:px-6">
        {nextTurn ? (
          <Link
            href={`/duels/${nextTurn.id}`}
            className="mb-2 flex items-center gap-3 rounded-(--radius-sheet) border border-rubric/40 bg-rubric/10 p-3 transition-colors hover:border-rubric"
          >
            <span aria-hidden="true" className="relative grid size-3 place-items-center">
              <span className="absolute size-3 animate-ping rounded-full bg-rubric/40 motion-reduce:animate-none" />
              <span className="size-2 rounded-full bg-rubric" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-rubric">
                {myTurn.length > 1
                  ? `دورك الآن في ${formatInteger(myTurn.length)} سجالات`
                  : 'دورك الآن'}
              </span>
              <span className="block truncate text-sm text-ink-soft">
                {nextTurn.opponentName ? `مع ${nextTurn.opponentName}` : 'سجال جارٍ'} ·{' '}
                {formatInteger(nextTurn.myScore)} – {formatInteger(nextTurn.theirScore)}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-action px-3.5 py-1.5 text-sm font-semibold text-on-action">
              تابِع
            </span>
          </Link>
        ) : null}

        <RankLevelCard
          rating={myRating}
          xp={myXp}
          actions={
            <Link
              href="/duels/leaderboard"
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-3 text-center text-sm font-medium wrap-anywhere text-ink transition-colors hover:border-accent"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="size-4 fill-none stroke-current text-accent"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a2 2 0 0 0 3 3M16 6h3a2 2 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4" />
              </svg>
              لوحة المتصدرين
            </Link>
          }
        />

        <DuelHub initialRating={myRating} duelList={duelList} />

        <details className="group mt-4 rounded-(--radius-sheet) border border-line bg-surface/70 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-medium">
            كيف يجري السجال؟
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-4 text-ink-soft transition-transform duration-200 group-open:rotate-180"
            >
              <path
                d="M3.5 6l4.5 4.5L12.5 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </summary>
          <div className="border-t border-line/70 px-4 pb-4 pt-3">
            <ol className="space-y-2.5 text-sm leading-relaxed text-ink-soft">
              {STEPS.map((step, index) => (
                <li key={step} className="flex gap-2.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-line bg-paper text-xs font-semibold text-ink tabular-nums">
                    {formatInteger(index + 1)}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs leading-relaxed text-ink-soft">
              الخصم الافتراضي خصم آلي يجيبك بأبيات موثّقة من المكتبة فقط؛ ليس شاعرًا ولا ذكاءً يتقمّص
              شاعرًا.
            </p>
          </div>
        </details>
      </div>
    </>
  );
}
