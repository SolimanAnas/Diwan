'use client';

import { useEffect, useActionState, useState } from 'react';
import { ProfileAvatarPicker } from '@/components/profile-avatar';
import { Button } from '@/components/ui/button';
import { FormMessage, TextAreaField, TextField } from '@/components/ui/field';
import { formatInteger } from '@/lib/format';
import { BIO_MAX, DISPLAY_NAME_MAX } from '@/lib/profile-rules';
import { refreshViewer } from '@/lib/use-viewer';
import { updateProfile, type ProfileSettingsState } from './actions';

export function ProfileForm({
  displayName,
  bio,
  avatarUrl,
}: {
  displayName: string;
  bio: string;
  avatarUrl: string | null;
}) {
  const [state, action, pending] = useActionState<ProfileSettingsState, FormData>(updateProfile, {
    values: { displayName, bio },
  });
  const [bioLength, setBioLength] = useState([...(state.values?.bio ?? bio)].length);

  useEffect(() => {
    if (state.saved) refreshViewer();
  }, [state.saved, state.values?.displayName]);

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm font-medium text-ink">صورة الملف</p>
        <ProfileAvatarPicker displayName={displayName} initialAvatarUrl={avatarUrl} />
      </div>
      <form action={action} className="space-y-5" noValidate>
        <TextField
          label="الاسم"
          name="displayName"
          autoComplete="name"
          maxLength={DISPLAY_NAME_MAX}
          defaultValue={state.values?.displayName ?? displayName}
          error={state.fieldErrors?.displayName}
          required
        />
        <TextAreaField
          label="نبذة"
          name="bio"
          rows={4}
          maxLength={BIO_MAX}
          defaultValue={state.values?.bio ?? bio}
          onChange={(event) => setBioLength([...event.target.value].length)}
          hint={`${formatInteger(bioLength)} من ${formatInteger(BIO_MAX)} حرفًا. عن ذائقتك، وشعرائك، وما تحب أن تقرأ.`}
          error={state.fieldErrors?.bio}
        />
        {state.formError ? <FormMessage tone="error">{state.formError}</FormMessage> : null}
        {state.saved && !pending ? <FormMessage tone="success">حُفظت التعديلات.</FormMessage> : null}
        <Button type="submit" disabled={pending}>
          {pending ? 'جارٍ الحفظ…' : 'احفظ التعديلات'}
        </Button>
      </form>
    </div>
  );
}
