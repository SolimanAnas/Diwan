import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { GroupImageEditor } from '@/components/group-image-editor';
import { getGroupDetail } from '@/lib/groups';
import { UUID_RE } from '@/lib/http';
import { requireProfile } from '@/lib/viewer';
import { GroupOpening } from './group-opening';
import { DeleteGroupForm, GroupSettingsForm } from './group-settings-form';

export const metadata: Metadata = { robots: { index: false }, title: 'إعدادات المجموعة' };

/** Whole hours until `date`, rounded up; 0 once it has passed. */
function hoursUntil(date: Date | null): number {
  return date ? Math.max(0, Math.ceil((date.getTime() - Date.now()) / 3_600_000)) : 0;
}

export default async function GroupSettingsPage({ params }: PageProps<'/groups/[id]/settings'>) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const viewer = await requireProfile(`/groups/${id}/settings`);
  const group = await getGroupDetail(id, viewer.user.id);
  // Only the founder manages a group; anyone else gets the group's page as if this did not exist.
  if (!group || group.role !== 'owner') notFound();
  const base = `/groups/${group.id}`;

  return (
    <div className="majlis-theme">
      <div className="mx-auto w-full max-w-xl px-3 py-1.5 sm:px-4 sm:py-3">
        <nav aria-label="مسار الصفحة" className="mb-2 text-sm text-ink-soft">
          <Link href="/groups" className="hover:text-ink hover:underline">
            المجموعات
          </Link>
          <span aria-hidden="true" className="mx-1.5">
            ‹
          </span>
          <Link href={base} className="hover:text-ink hover:underline">
            <bdi>{group.name}</bdi>
          </Link>
        </nav>
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-verse text-2xl font-bold">إعدادات المجموعة</h1>
          <Link href={base} className="text-sm text-rubric hover:underline">
            عودة إلى المجموعة
          </Link>
        </div>
        <div className="mt-4 space-y-5">
          <section aria-label="صور المجموعة" className="space-y-3">
            <GroupImageEditor
              groupId={group.id}
              groupName={group.name}
              kind="cover"
              initialUrl={group.coverUrl}
            />
            <GroupImageEditor
              groupId={group.id}
              groupName={group.name}
              kind="icon"
              initialUrl={group.iconUrl}
            />
          </section>
          <GroupSettingsForm
            groupId={group.id}
            initial={{
              name: group.name,
              description: group.description,
              category: group.category,
              rules: group.rules,
              visibility: group.visibility,
            }}
          />
          {group.visibility === 'private' ? (
            <GroupOpening
              groupId={group.id}
              opensFrom={group.opensFrom?.toISOString() ?? null}
              hoursLeft={hoursUntil(group.opensFrom)}
            />
          ) : null}
          <DeleteGroupForm
            groupId={group.id}
            groupName={group.name}
            visibility={group.visibility}
          />
        </div>
      </div>
    </div>
  );
}
