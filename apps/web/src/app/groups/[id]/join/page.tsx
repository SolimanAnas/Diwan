import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { JoinWithInviteButton } from '@/components/group-access-tools';
import { GroupMark } from '@/components/group-mark';
import { ButtonLink } from '@/components/ui/button';
import { formatCount, MEMBER_FORMS } from '@/lib/format';
import { GROUP_INVITE_CODE_RE, groupInvitePath } from '@/lib/group-rules';
import { getGroupDetail, inviteCodeWorks } from '@/lib/groups';
import { UUID_RE } from '@/lib/http';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { robots: { index: false }, title: 'دعوة إلى مجموعة' };

/** Where a private group's invite link lands: who invited you in, and one button to join. */
export default async function JoinGroupPage({
  params,
  searchParams,
}: PageProps<'/groups/[id]/join'>) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const query = await searchParams;
  const code = typeof query.code === 'string' ? query.code : '';
  const viewer = await getViewer();
  const viewerId = viewer?.user.id ?? null;
  const group = await getGroupDetail(id, viewerId);
  if (!group) notFound();
  const base = `/groups/${group.id}`;
  if (group.role !== null || group.visibility === 'open') redirect(base);
  const works = GROUP_INVITE_CODE_RE.test(code) && (await inviteCodeWorks(group.id, code));
  const signInHref = `/sign-in?next=${encodeURIComponent(groupInvitePath(group.id, code))}`;

  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-md px-4 py-8">
        <section
          className="rounded-(--radius-sheet) border border-line/80 bg-surface p-6 text-center shadow-[0_10px_30px_-22px_rgb(80_55_10/0.45)]"
          data-testid="group-join-invite"
        >
          <GroupMark name={group.name} imageUrl={group.iconUrl} size="lg" className="mx-auto" />
          <p className="mt-4 text-sm text-ink-soft">
            {works ? 'دُعيت إلى مجموعة خاصة' : 'مجموعة خاصة'}
          </p>
          <h1 className="mt-1 font-verse text-2xl leading-snug font-bold wrap-anywhere">
            <bdi>{group.name}</bdi>
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            {formatCount(group.memberCount, MEMBER_FORMS)}
          </p>
          {group.description ? (
            <p className="mt-3 line-clamp-4 text-pretty whitespace-pre-line wrap-anywhere">
              {group.description}
            </p>
          ) : null}
          <div className="mt-6 flex flex-col items-center gap-3">
            {!works ? (
              <>
                <p className="text-sm text-danger" role="status">
                  رابط الدعوة هذا لم يعد يعمل. اطلب رابطًا جديدًا ممن أرسله.
                </p>
                <Link href={base} className="text-sm text-rubric hover:underline">
                  افتح صفحة المجموعة
                </Link>
              </>
            ) : viewer?.profile ? (
              <JoinWithInviteButton groupId={group.id} code={code} />
            ) : (
              <ButtonLink href={signInHref}>سجّل الدخول لتنضم</ButtonLink>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
