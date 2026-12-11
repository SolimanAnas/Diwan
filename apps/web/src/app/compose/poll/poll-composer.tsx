'use client';

import { useActionState, useState } from 'react';
import { createPollAction, type NewPollState } from '@/app/actions/polls';
import { Button } from '@/components/ui/button';
import { FormMessage, TextAreaField, TextField } from '@/components/ui/field';
import { submitKeepingInput } from '@/lib/forms';
import {
  POLL_DURATIONS,
  POLL_DURATION_LABELS,
  POLL_OPTION_MAX,
  POLL_OPTIONS_MAX,
  POLL_OPTIONS_MIN,
  POLL_QUESTION_MAX,
} from '@/lib/poll-rules';

const chip =
  'flex min-h-10 cursor-pointer items-center justify-center rounded-(--radius-control) ' +
  'border-[1.5px] border-line bg-surface px-1 text-sm transition-colors has-[:checked]:border-ink has-[:checked]:bg-selected has-[:checked]:font-semibold ' +
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus';

export function PollComposer() {
  const [state, action, pending] = useActionState<NewPollState, FormData>(createPollAction, {});
  const [count, setCount] = useState(POLL_OPTIONS_MIN);

  return (
    <form onSubmit={submitKeepingInput(action)} className="space-y-4" noValidate>
      <TextAreaField
        label="السؤال"
        name="question"
        rows={3}
        maxLength={POLL_QUESTION_MAX}
        hint="مثل: ما أفخر بيت قالته العرب؟"
        required
      />
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">الخيارات</legend>
        {Array.from({ length: count }, (_, index) => (
          <TextField
            key={index}
            label={`الخيار ${index + 1}`}
            name="option"
            maxLength={POLL_OPTION_MAX}
          />
        ))}
        {count < POLL_OPTIONS_MAX ? (
          <Button type="button" variant="quiet" onClick={() => setCount((n) => n + 1)}>
            أضف خيارًا
          </Button>
        ) : null}
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">مدة التصويت</legend>
        <div className="grid grid-cols-4 gap-2">
          {POLL_DURATIONS.map((duration) => (
            <label key={duration} className={chip}>
              <input
                type="radio"
                name="duration"
                value={duration}
                defaultChecked={duration === '3d'}
                className="sr-only"
              />
              {POLL_DURATION_LABELS[duration]}
            </label>
          ))}
        </div>
      </fieldset>
      {state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Button type="submit" disabled={pending} className="min-h-12 w-full">
        {pending ? 'ننشر الاستطلاع…' : 'انشر الاستطلاع'}
      </Button>
    </form>
  );
}
