'use client';

import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormMessage, TextField } from '@/components/ui/field';
import { DISPLAY_NAME_MAX } from '@/lib/profile-rules';
import { createProfile, type OnboardingState } from './actions';

export function OnboardingForm({
  next,
  suggestedName,
}: {
  next: string | null;
  suggestedName: string;
}) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(createProfile, {});
  // Only drives the URL preview; the field itself stays uncontrolled so text
  // typed before hydration is never lost.
  const [handle, setHandle] = useState(state.values?.handle ?? '');

  return (
    <form action={action} className="space-y-5" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <TextField
        label="الاسم"
        name="displayName"
        autoComplete="name"
        maxLength={DISPLAY_NAME_MAX}
        defaultValue={state.values?.displayName ?? suggestedName}
        error={state.fieldErrors?.displayName}
        required
      />
      <TextField
        label="المعرّف"
        name="handle"
        dir="ltr"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        defaultValue={state.values?.handle ?? ''}
        onChange={(event) => setHandle(event.target.value.toLowerCase())}
        hint={
          <>
            حروف لاتينية صغيرة وأرقام وشرطة سفلية. سيكون عنوان صفحتك{' '}
            <bdi dir="ltr" className="font-medium text-ink">
              /u/{handle.trim() || 'handle'}
            </bdi>
          </>
        }
        error={state.fieldErrors?.handle}
        className="text-start"
        required
      />
      {state.formError ? <FormMessage tone="error">{state.formError}</FormMessage> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'جارٍ الحفظ…' : 'احفظ وادخل'}
      </Button>
    </form>
  );
}
