'use client';

import { useEffect, useActionState, useState } from 'react';
import { ProfileAvatarPicker } from '@/components/profile-avatar';
import { SegmentedControl } from '@/components/segmented-control';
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
  gender,
  duelOpponentGender,
}: {
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  gender: 'male' | 'female' | null;
  duelOpponentGender: 'any' | 'male' | 'female';
}) {
  const [state, action, pending] = useActionState<ProfileSettingsState, FormData>(updateProfile, {
    values: { displayName, bio, gender: gender ?? '', duelOpponentGender },
  });
  const [genderValue, setGenderValue] = useState<'' | 'male' | 'female'>(
    (state.values?.gender as '' | 'male' | 'female' | undefined) ?? gender ?? '',
  );
  const [opponents, setOpponents] = useState<'any' | 'male' | 'female'>(
    (state.values?.duelOpponentGender as 'any' | 'male' | 'female' | undefined) ??
      duelOpponentGender,
  );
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
        <div>
          <p className="mb-2 text-sm font-medium text-ink">الجنس</p>
          <input type="hidden" name="gender" value={genderValue} />
          <SegmentedControl
            label="الجنس"
            value={genderValue}
            onChange={setGenderValue}
            options={[
              { value: 'male', label: 'ذكر' },
              { value: 'female', label: 'أنثى' },
              { value: '', label: 'لا أحدد' },
            ]}
          />
          <p className="mt-1.5 text-sm text-ink-soft">
            ليخاطبك ديوان ويذكرك بما يناسبك (أعجبَ / أعجبتْ). لا يظهر في ملفك.
          </p>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-ink">خصومك في السجال المصنّف</p>
          <input type="hidden" name="duelOpponentGender" value={opponents} />
          <SegmentedControl
            label="خصومك في السجال المصنّف"
            value={opponents}
            onChange={setOpponents}
            options={[
              { value: 'any', label: 'الجميع' },
              { value: 'male', label: 'الذكور فقط' },
              { value: 'female', label: 'الإناث فقط' },
            ]}
          />
          <p className="mt-1.5 text-sm text-ink-soft">
            يقرن البحث عن خصم بين قارئين يقبل كلٌّ منهما الآخر. سجالات الأصدقاء بالدعوة لا تتأثر.
          </p>
        </div>
        {state.formError ? <FormMessage tone="error">{state.formError}</FormMessage> : null}
        {state.saved && !pending ? <FormMessage tone="success">حُفظت التعديلات.</FormMessage> : null}
        <Button type="submit" disabled={pending}>
          {pending ? 'جارٍ الحفظ…' : 'احفظ التعديلات'}
        </Button>
      </form>
    </div>
  );
}
