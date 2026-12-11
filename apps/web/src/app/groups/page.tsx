import type { Metadata } from 'next';
import Link from 'next/link';
import { listGroups } from '@/lib/groups';
import { getViewer } from '@/lib/viewer';
import { buttonClass } from '@/components/ui/button';

export const metadata: Metadata = { title: 'المجموعات' };

export default async function GroupsPage() {
  const viewer = await getViewer();
  const groups = await listGroups(viewer?.user.id ?? null);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-3 pb-28 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-verse text-2xl font-bold">المجموعات</h1>
        {viewer?.profile ? (
          <Link href="/groups/new" className={buttonClass('primary', 'min-h-10 px-4 text-sm')}>
            أسّس مجموعة
          </Link>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-ink-soft">حلقات مفتوحة يجمعها ذوق واحد؛ انضم وانشر فيها.</p>
      {groups.length === 0 ? (
        <p className="mt-8 text-ink-soft">لا مجموعات بعد. كن أول من يؤسّس واحدة.</p>
      ) : (
        <ul className="mt-5 divide-y divide-line border-y border-line" data-testid="group-list">
          {groups.map((group) => (
            <li key={group.id}>
              <Link href={`/groups/${group.id}`} className="block py-4">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-verse text-lg font-bold">{group.name}</span>
                  <span className="shrink-0 text-sm text-ink-soft">
                    {group.memberCount} عضوًا
                    {group.role ? ' · أنت عضو' : ''}
                  </span>
                </span>
                {group.description ? (
                  <span className="mt-1 block text-sm text-ink-soft">{group.description}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
