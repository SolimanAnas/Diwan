import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ButtonLink } from '@/components/ui/button';
import { getDb } from '@/lib/db';
import { formatMonthYear } from '@/lib/format';
import { handleSchema } from '@/lib/profile-rules';
import { getViewer } from '@/lib/viewer';

const getProfile = cache(async (rawHandle: string) => {
  const parsed = handleSchema.safeParse(decodeURIComponent(rawHandle));
  if (!parsed.success) return null;
  const [profile] = await getDb()
    .select({
      userId: schema.profiles.userId,
      handle: schema.profiles.handle,
      displayName: schema.profiles.displayName,
      bio: schema.profiles.bio,
      createdAt: schema.profiles.createdAt,
    })
    .from(schema.profiles)
    .where(eq(schema.profiles.handle, parsed.data))
    .limit(1);
  return profile ?? null;
});

export async function generateMetadata({ params }: PageProps<'/u/[handle]'>): Promise<Metadata> {
  const profile = await getProfile((await params).handle);
  if (!profile) return { title: 'ملف غير موجود' };
  return {
    title: profile.displayName,
    description: profile.bio ?? undefined,
  };
}

export default async function ProfilePage({ params }: PageProps<'/u/[handle]'>) {
  const profile = await getProfile((await params).handle);
  if (!profile) notFound();

  const viewer = await getViewer();
  const isOwner = viewer?.user.id === profile.userId;
  const initial = [...profile.displayName.trim()][0] ?? '؟';

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <section className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <span
          aria-hidden="true"
          className="grid size-20 shrink-0 place-items-center rounded-full bg-action font-verse text-4xl leading-none text-on-action"
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="font-verse text-3xl font-bold leading-[1.5] sm:text-4xl">
            {profile.displayName}
          </h1>
          <div className="space-y-0.5 text-ink-soft">
            <p>
              <bdi dir="ltr">@{profile.handle}</bdi>
            </p>
            <p>في المجلس منذ {formatMonthYear(profile.createdAt)}</p>
          </div>
          {profile.bio ? (
            <p className="max-w-[60ch] whitespace-pre-line pt-2 text-lg">{profile.bio}</p>
          ) : isOwner ? (
            <p className="pt-2 text-ink-soft">لم تكتب نبذة بعد. أضف سطرًا عن ذائقتك الشعرية.</p>
          ) : null}
        </div>
        {isOwner ? (
          <ButtonLink href="/settings" variant="secondary" className="self-start">
            عدّل ملفك
          </ButtonLink>
        ) : null}
      </section>
    </div>
  );
}
