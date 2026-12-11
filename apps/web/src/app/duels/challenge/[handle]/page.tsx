import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Avatar } from '@/components/avatar';
import { avatarUrlFor } from '@/lib/avatar';
import { getDb } from '@/lib/db';
import { requireProfile } from '@/lib/viewer';
import { ChallengeForm } from './challenge-form';

export const metadata: Metadata = { title: 'تحدَّ في مساجلة', robots: { index: false } };

export default async function ChallengePage({ params }: PageProps<'/duels/challenge/[handle]'>) {
  const { handle } = await params;
  const viewer = await requireProfile(`/duels/challenge/${handle}`);
  if (!/^[a-z0-9_]{2,40}$/u.test(handle)) notFound();
  const [target] = await getDb()
    .select({
      userId: schema.profiles.userId,
      handle: schema.profiles.handle,
      displayName: schema.profiles.displayName,
      avatarAt: schema.profiles.avatarUpdatedAt,
    })
    .from(schema.profiles)
    .where(eq(schema.profiles.handle, handle))
    .limit(1);
  if (!target) notFound();
  if (target.userId === viewer.user.id) redirect('/duels');

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <div className="flex items-center gap-4">
        <Avatar
          displayName={target.displayName}
          avatarUrl={avatarUrlFor(target.userId, target.avatarAt)}
          sizeClass="size-16 text-2xl"
        />
        <div>
          <p className="text-sm text-ink-soft">تحدٍّ في مساجلة</p>
          <h1 className="font-verse text-3xl font-bold">{target.displayName}</h1>
        </div>
      </div>
      <p className="mt-3 text-ink-soft">اختر قواعد السجال ومهلة الردّ، فيصله إشعار بتحدّيك.</p>
      <div className="manuscript-frame mt-4 p-3 sm:p-5">
        <ChallengeForm handle={target.handle} displayName={target.displayName} />
      </div>
    </div>
  );
}
