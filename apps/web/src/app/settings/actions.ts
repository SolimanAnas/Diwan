'use server';

import { schema } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getDb } from '@/lib/db';
import { updateProfileSchema } from '@/lib/profile-rules';
import { getViewer } from '@/lib/viewer';

export interface ProfileSettingsState {
  fieldErrors?: { displayName?: string; bio?: string };
  formError?: string;
  saved?: boolean;
  values?: { displayName: string; bio: string };
}

export async function updateProfile(
  _previous: ProfileSettingsState,
  formData: FormData,
): Promise<ProfileSettingsState> {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/settings');
  if (!viewer.profile) redirect('/onboarding?next=/settings');

  const values = {
    displayName: String(formData.get('displayName') ?? ''),
    bio: String(formData.get('bio') ?? ''),
  };
  const parsed = updateProfileSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: ProfileSettingsState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if ((field === 'displayName' || field === 'bio') && !fieldErrors[field]) {
        fieldErrors[field] = issue.message;
      }
    }
    return { fieldErrors, values };
  }

  try {
    await getDb()
      .update(schema.profiles)
      .set({ displayName: parsed.data.displayName, bio: parsed.data.bio })
      .where(eq(schema.profiles.userId, viewer.user.id));
  } catch (error) {
    console.error('updateProfile failed', error);
    return { formError: 'تعذّر حفظ التعديلات. حاول مرة أخرى.', values };
  }

  // The display name also appears in the header, which lives in the root layout.
  revalidatePath('/', 'layout');
  return {
    saved: true,
    values: { displayName: parsed.data.displayName, bio: parsed.data.bio ?? '' },
  };
}
