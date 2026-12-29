'use server';

import { schema } from '@workspace/db';
import { refresh } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getDb } from '@/lib/db';
import { createProfileSchema } from '@/lib/profile-rules';
import { recordReferral, REFERRAL_COOKIE } from '@/lib/referrals';
import { getViewer, safeNextPath } from '@/lib/viewer';

export interface OnboardingState {
  fieldErrors?: { handle?: string; displayName?: string };
  formError?: string;
  values?: { handle: string; displayName: string };
}

function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string } })?.cause ?? (error as { code?: string });
  return cause?.code === '23505';
}

export async function createProfile(
  _previous: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/onboarding');

  const values = {
    handle: String(formData.get('handle') ?? ''),
    displayName: String(formData.get('displayName') ?? ''),
  };
  const next = safeNextPath(String(formData.get('next') ?? ''));

  if (viewer.profile) redirect(next ?? `/u/${viewer.profile.handle}`);

  const parsed = createProfileSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: OnboardingState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === 'handle' || field === 'displayName') && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return { fieldErrors, values };
  }

  try {
    await getDb().insert(schema.profiles).values({
      userId: viewer.user.id,
      handle: parsed.data.handle,
      displayName: parsed.data.displayName,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { fieldErrors: { handle: 'هذا المعرّف مستخدم. اختر غيره.' }, values };
    }
    console.error('createProfile failed', error);
    return { formError: 'تعذّر حفظ الملف. حاول مرة أخرى.', values };
  }

  // Arrived through a friend's invite link: remember who invited them (best effort).
  try {
    const jar = await cookies();
    const code = jar.get(REFERRAL_COOKIE)?.value;
    if (code) {
      await recordReferral(viewer.user.id, code);
      jar.delete(REFERRAL_COOKIE);
    }
  } catch (error) {
    console.error('recordReferral failed', error);
  }

  // Pages already visited must now know the profile. (Revalidating the root layout instead would
  // also throw away everything in the data cache, the whole library included.)
  refresh();
  redirect(next ?? `/u/${parsed.data.handle}`);
}
