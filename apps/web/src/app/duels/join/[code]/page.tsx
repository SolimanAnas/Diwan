import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { formatInteger } from '@/lib/format';
import { MODE_DESCRIPTIONS, MODE_LABELS } from '@/lib/duels/shared';
import { getInvite } from '@/lib/duels/view';
import { requireProfile } from '@/lib/viewer';
import { JoinForm } from './join-form';

export const metadata: Metadata = { title: 'دعوة إلى سجال', robots: { index: false } };

export default async function JoinDuelPage({ params }: PageProps<'/duels/join/[code]'>) {
  const { code } = await params;
  if (!/^[\w-]{8,32}$/u.test(code)) notFound();
  const viewer = await requireProfile(`/duels/join/${code}`);
  const invite = await getInvite(code);
  if (!invite) notFound();
  if (invite.hostId === viewer.user.id) redirect(`/duels/${invite.id}`);

  const open = invite.status === 'lobby';
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 sm:px-6">
      <p className="text-sm text-ink-soft">دعوة إلى سجال</p>
      <div className="mt-3 flex items-center gap-4">
        <Avatar
          displayName={invite.hostName}
          avatarUrl={invite.hostAvatarUrl}
          sizeClass="size-16 text-2xl"
          label={`صورة ${invite.hostName}`}
        />
        <h1 className="font-verse text-3xl font-bold">{invite.hostName} يدعوك إلى المساجلة</h1>
      </div>
      <dl className="mt-6 space-y-3 rounded-(--radius-sheet) border border-line bg-surface p-5">
        <div>
          <dt className="text-sm text-ink-soft">النوع</dt>
          <dd>
            {MODE_LABELS[invite.rules.mode]}
            {invite.rules.letter ? (
              <>
                {' '}
                — حرف <span className="font-verse text-xl text-rubric">{invite.rules.letter}</span>
              </>
            ) : null}
            <span className="block text-sm text-ink-soft">
              {MODE_DESCRIPTIONS[invite.rules.mode]}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-ink-soft">الوقت</dt>
          <dd>{formatInteger(invite.rules.turnSeconds)} ثانية لكل بيت</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-soft">يخسر من يُخطئ</dt>
          <dd>{formatInteger(invite.rules.strikesToLose)} مرات</dd>
        </div>
      </dl>
      {open ? (
        <>
          <p className="mt-6 text-ink-soft">حين تنضم يبدأ السجال، وتبدأ أنت بالبيت الأول.</p>
          <div className="mt-4">
            <JoinForm code={code} />
          </div>
        </>
      ) : (
        <p className="mt-6 font-medium">لم تعد هذه الدعوة متاحة: بدأ السجال أو أُلغي.</p>
      )}
    </div>
  );
}
