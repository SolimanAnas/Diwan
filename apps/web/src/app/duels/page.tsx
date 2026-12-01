import type { Metadata } from 'next';
import Link from 'next/link';
import { formatInteger, formatRelativeTime } from '@/lib/format';
import { MODE_LABELS } from '@/lib/duels/shared';
import { listMyDuels, type DuelListItem } from '@/lib/duels/view';
import { requireProfile } from '@/lib/viewer';
import { NewDuelForm } from './new-duel-form';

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
  const duels = await listMyDuels(viewer.user.id);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-verse text-3xl font-bold">السجال</h1>
      <p className="mt-2 text-ink-soft">
        مساجلة بالتناوب: تُنشد بيتًا بصوتك، فنتعرّف عليه في المكتبة ونتحقق من الحرف، ثم يأتي دور خصمك.
        ما لم نوثّقه يُعرض على خصمك ليقبله أو يعترض عليه، ولا يُحتسب عليك خطأً لمجرد أننا لم نتعرّف عليه.
      </p>

      <section aria-labelledby="new-duel" className="mt-10">
        <h2 id="new-duel" className="font-verse text-2xl font-bold">
          سجال جديد
        </h2>
        <div className="mt-5">
          <NewDuelForm />
        </div>
      </section>

      <section aria-labelledby="my-duels" className="mt-12">
        <h2 id="my-duels" className="font-verse text-2xl font-bold">
          سجالاتك
        </h2>
        {duels.length === 0 ? (
          <p className="mt-4 text-ink-soft">لم تساجل أحدًا بعد. ابدأ بالتدريب مع المكتبة.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {duels.map((duel) => (
              <li key={duel.id}>
                <Link
                  href={`/duels/${duel.id}`}
                  className="flex min-h-16 items-center justify-between gap-4 py-3 hover:bg-surface"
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
                      className={`block text-sm ${
                        duel.status === 'active' && duel.myTurn
                          ? 'font-semibold text-rubric'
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
        )}
      </section>
    </div>
  );
}
