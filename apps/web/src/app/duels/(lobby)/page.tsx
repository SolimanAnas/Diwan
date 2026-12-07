import type { Metadata } from 'next';
import Link from 'next/link';
import { schema } from '@workspace/db';
import { INITIAL_RATING } from '@workspace/duel-engine';
import { eq } from 'drizzle-orm';
import { PageHero } from '@/components/page-hero';
import { RankLevelCard } from '@/components/rank-level-card';
import { getDb } from '@/lib/db';
import { formatInteger, formatRelativeTime } from '@/lib/format';
import { MODE_LABELS } from '@/lib/duels/shared';
import { listMyDuels, type DuelListItem } from '@/lib/duels/view';
import { requireProfile } from '@/lib/viewer';
import { DuelHub } from './duel-hub';

export const metadata: Metadata = { title: 'السجال' };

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

export default async function DuelsPage() {
  const viewer = await requireProfile('/duels');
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

  const duelList =
    duels.length === 0 ? null : (
      <section id="my-duels" aria-labelledby="my-duels-heading" className="mt-5 scroll-mt-20">
        <h2 id="my-duels-heading" className="font-verse text-2xl font-bold">
          سجالاتك
        </h2>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {duels.map((duel) => (
            <li key={duel.id}>
              <Link
                href={`/duels/${duel.id}`}
                className="-mx-3 flex min-h-16 items-center justify-between gap-4 rounded-xl px-3 py-3 transition-colors duration-150 hover:bg-surface"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {duel.opponentName ? `مع ${duel.opponentName}` : 'دعوة لم تُقبل بعد'}
                  </span>
                  <span className="block text-sm text-ink-soft">
                    {MODE_LABELS[duel.mode]} · {formatRelativeTime(duel.updatedAt)}
                  </span>
                </span>
                <span className="shrink-0 text-end">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs ${
                      duel.status === 'active' && duel.myTurn
                        ? 'bg-rubric/10 font-semibold text-rubric'
                        : 'text-ink-soft'
                    }`}
                  >
                    {statusLine(duel)}
                  </span>
                  {duel.status !== 'lobby' ? (
                    <span className="block font-medium tabular-nums">
                      {formatInteger(duel.myScore)} – {formatInteger(duel.theirScore)}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );

  const chip =
    'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-accent';

  return (
    <>
      <PageHero
        src="/brand/duels-banner.webp"
        width={1200}
        height={298}
        title="السجال"
        tagline="مساجلة بالتناوب"
      />
      <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-3 sm:px-6">
        <p className="text-sm leading-relaxed text-ink-soft">
          مساجلة صوتية بالتناوب: تُنشد بيتًا ونتحقق من حرفه في المكتبة، ثم يأتي دور خصمك.
        </p>
        <details className="group mt-1.5 text-sm [&_summary::-webkit-details-marker]:hidden">
          <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 font-medium text-rubric">
            قواعد التحقق والاعتراض
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="size-4 transition-transform duration-200 group-open:rotate-180"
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
          <p className="mt-1 leading-relaxed text-ink-soft">
            ما لم نوثّقه يُعرض على خصمك ليقبله أو يعترض عليه، ولا يُحتسب عليك خطأً لمجرد أننا لم نتعرّف
            عليه. والخصم الافتراضي خصم آلي يجيبك بأبيات موثّقة من المكتبة فقط؛ ليس شاعرًا ولا ذكاءً
            يتقمّص شاعرًا.
          </p>
        </details>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link href="/duels/leaderboard" className={chip}>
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
            <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
              <path
                d="M10 3.5 5.5 8l4.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
          {duels.length > 0 ? (
            <a href="#my-duels" className={chip}>
              سجالاتك
              <span className="tabular-nums text-ink-soft">{formatInteger(duels.length)}</span>
            </a>
          ) : null}
        </div>

        <div className="mt-4">
          <RankLevelCard rating={myRating} xp={myXp} />
        </div>

        <DuelHub initialRating={myRating} duelList={duelList} />
      </div>
    </>
  );
}
