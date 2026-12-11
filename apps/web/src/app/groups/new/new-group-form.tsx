'use client';

import { useActionState } from 'react';
import { createGroupAction, type NewGroupState } from '@/app/actions/groups';
import { Button } from '@/components/ui/button';
import { FormMessage, TextAreaField, TextField } from '@/components/ui/field';
import { submitKeepingInput } from '@/lib/forms';
import { GROUP_DESCRIPTION_MAX, GROUP_NAME_MAX } from '@/lib/group-rules';

export function NewGroupForm() {
  const [state, action, pending] = useActionState<NewGroupState, FormData>(createGroupAction, {});
  return (
    <form onSubmit={submitKeepingInput(action)} className="space-y-4" noValidate>
      <TextField
        label="اسم المجموعة"
        name="name"
        maxLength={GROUP_NAME_MAX}
        hint="مثل: عشّاق المتنبي، أو شعر البادية"
        required
      />
      <TextAreaField
        label="وصف قصير (اختياري)"
        name="description"
        rows={3}
        maxLength={GROUP_DESCRIPTION_MAX}
      />
      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Button type="submit" disabled={pending} className="min-h-12 w-full">
        {pending ? 'نؤسّس المجموعة…' : 'أسّس المجموعة'}
      </Button>
    </form>
  );
}
