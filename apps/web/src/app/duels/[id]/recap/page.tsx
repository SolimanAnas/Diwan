import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ShareButton } from '@/components/share-button';
import { Verse } from '@/components/verse';
import { getRecap, type RecapView } from '@/lib/duels/recap';
import { MODE_LABELS, REASON_LABELS, RESULT_REASON_LABELS, verdictLabel } from '@/lib/duels/shared';
import { formatDate, formatInteger } from '@/lib/format';
import { UUID_RE } from '@/lib/http';
import { getViewer } from '@/lib/viewer';
import { VerseAudio, VerseSource } from '../duel-history';

const loadRecap = cache(async (id: string, viewerId: string | null) =>
  UUID_RE.test(id) ? getRecap(id, viewerId) : null,
);

function headline(recap: RecapView): string {
  const [a, b] = recap.players;
  if (!recap.result) return `سجال بين ${a.name} و${b.name}`;
  if (recap.result.winner === null) return `تعادل ${a.name} و${b.name}`;
  const winner = recap.players[recap.result.winner];
  const loser = recap.players[recap.result.winner === 0 ? 1 : 0];
  // «المكتبة» is feminine: the verb agrees with it.
  return `${winner.kind === 'library_bot' ? 'فازت' : 'فاز'} ${winner.name} على ${loser.name}`;
}

export async function generateMetadata({
  params,
}: PageProps<'/duels/[id]/recap'>): Promise<Metadata> {
  const viewer = await getViewer();
  const recap = await loadRecap((await params).id, viewer?.user.id ?? null);
  if (!recap) return { title: 'ملخص سجال', robots: { index: false } };
  const title = headline(recap);
  const description = `سجال شعري ${MODE_LABELS[recap.rules.mode]}: ${formatInteger(recap.turns.length)} دورًا، النتيجة ${formatInteger(recap.players[0].score)}–${formatInteger(recap.players[1].score)}.`;
  return {
    title,
    description,
    // Only a public recap may be indexed; a players' preview never is.
    robots: recap.isPublic ? undefined : { index: false },
    openGraph: { title, description, type: 'article' },
  };
}

/**
 * A finished duel, as its players agreed to share it. Every verse keeps its
 * duel labels: how it was identified, how its text was entered, and how it
 * was judged — a typed or disputed verse never reads as verified.
 */
export default async function RecapPage({ params }: PageProps<'/duels/[id]/recap'>) {
  const { id } = await params;
  const viewer = await getViewer();
  const recap = await loadRecap(id, viewer?.user.id ?? null);
  if (!recap) notFound();

  return (
    <article className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      {!recap.isPublic ? (
        <p
          role="status"
          className="mb-6 rounded-(--radius-sheet) border border-line bg-surface p-4 text-sm"
          data-testid="recap-private"
        >
          معاينة خاصة بكما: لا يرى هذا الملخص غيركما حتى يوافق كل منكما على نشره من صفحة السجال.
        </p>
      ) : null}
      <p className="text-sm text-ink-soft">
        ملخص سجال · {MODE_LABELS[recap.rules.mode]}
        {recap.rules.letter ? ` — حرف ${recap.rules.letter}` : ''}
        {recap.endedAt ? ` · ${formatDate(new Date(recap.endedAt))}` : ''}
      </p>
      <h1 className="mt-1 font-verse text-3xl font-bold" data-testid="recap-headline">
        {headline(recap)}
      </h1>
      {recap.result ? (
        <p className="mt-1 text-ink-soft">{RESULT_REASON_LABELS[recap.result.reason]}</p>
      ) : null}

      <dl className="mt-6 grid grid-cols-2 gap-3">
        {recap.players.map((player) => (
          <div key={player.seat} className="rounded-(--radius-sheet) border border-line p-4">
            <dt className="truncate text-sm text-ink-soft">
              {player.handle ? (
                <Link href={`/u/${player.handle}`} className="hover:underline">
                  {player.name}
                </Link>
              ) : (
                player.name
              )}
              {player.kind === 'library_bot' ? (
                <span className="block text-xs">خصم آلي بأبيات المكتبة</span>
              ) : null}
            </dt>
            <dd className="mt-1 font-verse text-3xl font-bold tabular-nums">
              {formatInteger(player.score)}
            </dd>
          </div>
        ))}
      </dl>

      {recap.isPublic ? (
        <div className="mt-6">
          <ShareButton
            title={headline(recap)}
            text="ملخص سجال شعري"
            path={`/duels/${recap.id}/recap`}
          />
        </div>
      ) : null}

      <section aria-labelledby="recap-verses" className="mt-10">
        <h2 id="recap-verses" className="font-verse text-2xl font-bold">
          الأبيات
        </h2>
        <ol className="mt-4 space-y-4">
          {recap.turns.map((turn) => {
            const counted = turn.verdict === 'valid' || turn.verdict === 'accepted_unverified';
            return (
              <li
                key={turn.number}
                data-testid="recap-turn"
                className="rounded-(--radius-sheet) border border-line bg-surface p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">
                    {formatInteger(turn.number)}. {recap.players[turn.seat].name}
                    {turn.requiredLetter ? (
                      <span className="text-ink-soft">
                        {' '}
                        · بحرف{' '}
                        <span className="font-verse text-base text-rubric">
                          {turn.requiredLetter}
                        </span>
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={counted ? 'font-semibold text-success' : 'font-semibold text-danger'}
                  >
                    {verdictLabel(turn)}
                    {turn.points > 0 ? ` (+${formatInteger(turn.points)})` : ''}
                  </span>
                </div>
                {turn.reason ? (
                  <p className="mt-1 text-sm text-danger">{REASON_LABELS[turn.reason]}</p>
                ) : null}
                {turn.verse && (turn.verse.sadr || turn.verse.ajuz) ? (
                  <div className="mt-3 space-y-2">
                    <Verse sadr={turn.verse.sadr} ajuz={turn.verse.ajuz} />
                    <VerseSource verse={turn.verse} />
                    {turn.verse.audioUrl ? (
                      <VerseAudio
                        verse={turn.verse}
                        label={`إلقاء البيت ${formatInteger(turn.number)}`}
                      />
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </section>

      <p className="mt-10 text-sm text-ink-soft">
        «موثّق» يعني أننا وجدنا البيت في المكتبة وسمعناه كما هو؛ «النص موثّق» أن نصه في المكتبة لكنه
        كُتب لا سُمع، فحكم فيه الخصم.{' '}
        <Link href="/about/trust" className="underline underline-offset-4">
          كيف نوثّق
        </Link>
      </p>
    </article>
  );
}
