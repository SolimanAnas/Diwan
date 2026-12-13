import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser, safeNextPath } from '@/lib/viewer';
import { OnboardingForm } from './onboarding-form';

export const metadata: Metadata = { robots: { index: false }, title: 'ملفك في المجلس' };

/**
 * First stop after every sign-in. People who already have a profile pass
 * straight through to where they were going.
 */
export default async function OnboardingPage({ searchParams }: PageProps<'/onboarding'>) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const viewer = await requireUser(`/onboarding${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  if (viewer.profile) redirect(next ?? `/u/${viewer.profile.handle}`);

  const suggestedName = viewer.user.name && !viewer.user.name.includes('@') ? viewer.user.name : '';

  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:py-20">
      <h1 className="font-verse text-3xl font-bold">عرّف بنفسك</h1>
      <p className="mt-3 text-ink-soft">
        اسمك هو ما يراه الآخرون في المجلس، والمعرّف هو عنوان صفحتك. تستطيع تعديل الاسم لاحقًا من
        الإعدادات.
      </p>
      <div className="mt-8">
        <OnboardingForm next={next} suggestedName={suggestedName} />
      </div>
    </div>
  );
}
