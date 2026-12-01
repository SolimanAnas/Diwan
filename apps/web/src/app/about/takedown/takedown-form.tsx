'use client';

import { useActionState } from 'react';
import { submitTakedown, type TakedownState } from '@/app/actions/takedowns';
import { Button } from '@/components/ui/button';
import { FormMessage, TextAreaField, TextField } from '@/components/ui/field';
import { submitKeepingInput } from '@/lib/forms';
import { useHydrated } from '@/lib/use-hydrated';

export function TakedownForm() {
  const [state, action, pending] = useActionState<TakedownState, FormData>(submitTakedown, {
    status: 'idle',
  });
  // Submitting needs JavaScript (it keeps input on errors); never fall back to a GET with personal data.
  const hydrated = useHydrated();

  if (state.status === 'sent') {
    return (
      <FormMessage tone="success">
        وصل طلبك. نراجعه ونراسلك على البريد الذي ذكرته، ونحجب النص المعني إن ثبت الحق.
      </FormMessage>
    );
  }

  return (
    <form method="post" onSubmit={submitKeepingInput(action)} className="space-y-5" noValidate>
      {/* Honeypot for bots: hidden from people and assistive technology. */}
      <div aria-hidden="true" className="absolute -start-[9999px] h-px w-px overflow-hidden">
        <label>
          لا تملأ هذا الحقل
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <TextField
        label="الاسم الكامل"
        name="claimantName"
        autoComplete="name"
        required
        error={state.fieldErrors?.claimantName}
      />
      <TextField
        label="البريد الإلكتروني"
        name="claimantEmail"
        type="email"
        dir="ltr"
        autoComplete="email"
        className="text-start"
        required
        error={state.fieldErrors?.claimantEmail}
      />

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">صفتك</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input type="radio" name="claimantRelationship" value="owner" />
          صاحب الحق في العمل
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="radio" name="claimantRelationship" value="agent" />
          وكيل مفوَّض عن صاحب الحق
        </label>
        {state.fieldErrors?.claimantRelationship ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {state.fieldErrors.claimantRelationship}
          </p>
        ) : null}
      </fieldset>

      <TextAreaField
        label="العمل المحمي"
        name="workDescription"
        rows={4}
        maxLength={3000}
        hint="اسم العمل ومؤلفه وتاريخ نشره، وما يثبت حقك فيه."
        required
        error={state.fieldErrors?.workDescription}
      />
      <TextAreaField
        label="روابط الصفحات المعنية في موقعنا"
        name="targetUrls"
        rows={3}
        dir="ltr"
        className="text-start"
        hint="رابط في كل سطر."
        required
        error={state.fieldErrors?.targetUrls}
      />

      <div className="space-y-1">
        <label className="flex gap-3">
          <input type="checkbox" name="goodFaith" className="mt-1.5" />
          <span>أقرّ بحسن نية أن نشر هذا النص هنا غير مأذون به، وأن ما ذكرته صحيح.</span>
        </label>
        {state.fieldErrors?.goodFaith ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {state.fieldErrors.goodFaith}
          </p>
        ) : null}
      </div>

      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}

      <Button type="submit" disabled={!hydrated || pending}>
        {pending ? 'جارٍ الإرسال…' : 'أرسل الطلب'}
      </Button>
    </form>
  );
}
