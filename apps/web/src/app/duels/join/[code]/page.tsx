import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { VoiceModelPrompt } from '@/components/voice-model-prompt';
import { formatInteger, formatRelativeTime } from '@/lib/format';
import { MODE_DESCRIPTIONS, MODE_LABELS } from '@/lib/duels/shared';
import { getInvite } from '@/lib/duels/view';
import { requireProfile } from '@/lib/viewer';
import { DeclineButton } from './decline-button';
import { JoinForm } from './join-form';

export const metadata: Metadata = { title: 'دعوة إلى سجال', robots: { index: false } };

export default async function JoinDuelPage({ params }: PageProps<'/duels/join/[code]'>) {
  const { code } = await params;
  if (!/^[\w-]{8,32}$/u.test(code)) notFound();
  const viewer = await requireProfile(`/duels/join/${code}`);
  const invite = await getInvite(code);
  if (!invite) notFound();
  if (invite.hostId === viewer.user.id) redirect(`/duels/${invite.id}`);

  // A challenge sent to one reader is theirs alone, and lapses on its own.
  const expired = invite.expired;
  const forSomeoneElse = invite.invitedUserId !== null && invite.invitedUserId !== viewer.user.id;
  const open = invite.status === 'lobby' && !expired && !forSomeoneElse;
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 sm:px-6">
      <p className="text-sm text-ink-soft">
        {invite.invitedUserId ? 'تحدٍّ في مساجلة' : 'دعوة إلى سجال'}
      </p>
      <div className="mt-3 flex items-center gap-4">
        <Avatar
          displayName={invite.hostName}
          avatarUrl={invite.hostAvatarUrl}
          sizeClass="size-16 text-2xl"
          label={`صورة ${invite.hostName}`}
        />
        <h1 className="font-verse text-3xl font-bold">
          {invite.invitedUserId
            ? `${invite.hostName} يتحدّاك في مساجلة`
            : `${invite.hostName} يدعوك إلى المساجلة`}
        </h1>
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
          {invite.expiresAt ? (
            <p className="mt-1 text-sm text-ink-soft" data-testid="invite-expiry">
              تنتهي مهلة التحدي {formatRelativeTime(new Date(invite.expiresAt))}.
            </p>
          ) : null}
          <VoiceModelPrompt className="mt-4" />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <JoinForm code={code} />
            {invite.invitedUserId ? <DeclineButton duelId={invite.id} /> : null}
          </div>
        </>
      ) : (
        <p className="mt-6 font-medium">
          {forSomeoneElse
            ? 'هذا التحدي موجَّه إلى قارئ آخر.'
            : expired && invite.status === 'lobby'
              ? 'انتهت مهلة هذا التحدي.'
              : 'لم تعد هذه الدعوة متاحة: بدأ السجال أو أُلغي.'}
        </p>
      )}
    </div>
  );
}
