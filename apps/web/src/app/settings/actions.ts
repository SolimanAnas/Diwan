'use server';

import { schema } from '@workspace/db';
import { eq, inArray } from 'drizzle-orm';
import { refresh, revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { updateProfileSchema } from '@/lib/profile-rules';
import { TASTE_MAX } from '@/lib/taste';
import { getViewer } from '@/lib/viewer';

export interface ProfileSettingsState {
  fieldErrors?: { displayName?: string; bio?: string };
  formError?: string;
  saved?: boolean;
  values?: {
    displayName: string;
    bio: string;
    gender: string;
    duelOpponentGender: string;
  };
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
    gender: String(formData.get('gender') ?? ''),
    duelOpponentGender: String(formData.get('duelOpponentGender') ?? 'any'),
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
    if (Object.keys(fieldErrors).length === 0) {
      return { formError: 'اختيار غير صالح. حاول مرة أخرى.', values };
    }
    return { fieldErrors, values };
  }

  try {
    await getDb()
      .update(schema.profiles)
      .set({
        displayName: parsed.data.displayName,
        bio: parsed.data.bio,
        gender: parsed.data.gender,
        duelOpponentGender: parsed.data.duelOpponentGender,
      })
      .where(eq(schema.profiles.userId, viewer.user.id));
  } catch (error) {
    console.error('updateProfile failed', error);
    return { formError: 'تعذّر حفظ التعديلات. حاول مرة أخرى.', values };
  }

  // Redraw this page and the header. Revalidating the root layout instead would also throw away
  // everything in the data cache, the whole library included.
  refresh();
  return {
    saved: true,
    values: {
      displayName: parsed.data.displayName,
      bio: parsed.data.bio ?? '',
      gender: parsed.data.gender ?? '',
      duelOpponentGender: parsed.data.duelOpponentGender,
    },
  };
}

export interface TasteState {
  status: 'idle' | 'saved' | 'error';
  message?: string;
}

const tasteSchema = z.object({
  themes: z
    .array(z.string().regex(/^[a-z0-9-]{1,40}$/u))
    .max(TASTE_MAX, `اختر ${TASTE_MAX} على الأكثر.`),
  poets: z
    .array(z.string().regex(/^[a-z0-9-]{1,64}$/u))
    .max(TASTE_MAX, `اختر ${TASTE_MAX} شعراء على الأكثر.`),
});

/** Replace the reader's interests and favourite poets. */
export async function updateTaste(_previous: TasteState, formData: FormData): Promise<TasteState> {
  const viewer = await getViewer();
  if (!viewer?.profile) redirect('/sign-in?next=/settings');
  const parsed = tasteSchema.safeParse({
    themes: [...new Set(formData.getAll('themes').map(String))],
    poets: [...new Set(formData.getAll('poets').map(String))],
  });
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0]?.message };

  const db = getDb();
  const { themes, poets, profileInterests, profileFavoritePoets } = schema;
  const [validThemes, validPoets] = await Promise.all([
    parsed.data.themes.length
      ? db
          .select({ slug: themes.slug })
          .from(themes)
          .where(inArray(themes.slug, parsed.data.themes))
      : Promise.resolve([]),
    parsed.data.poets.length
      ? db
          .select({ id: poets.id, slug: poets.slug })
          .from(poets)
          .where(inArray(poets.slug, parsed.data.poets))
      : Promise.resolve([]),
  ]);
  const poetIdBySlug = new Map(validPoets.map((p) => [p.slug, p.id]));

  await db.transaction(async (tx) => {
    await tx.delete(profileInterests).where(eq(profileInterests.userId, viewer.user.id));
    await tx.delete(profileFavoritePoets).where(eq(profileFavoritePoets.userId, viewer.user.id));
    if (validThemes.length) {
      await tx
        .insert(profileInterests)
        .values(validThemes.map((t) => ({ userId: viewer.user.id, themeSlug: t.slug })));
    }
    const orderedPoets = parsed.data.poets.flatMap((slug, position) => {
      const poetId = poetIdBySlug.get(slug);
      return poetId ? [{ userId: viewer.user.id, poetId, position }] : [];
    });
    if (orderedPoets.length) await tx.insert(profileFavoritePoets).values(orderedPoets);
  });
  revalidatePath(`/u/${viewer.profile.handle}`);
  return { status: 'saved' };
}
