'use client';

import { startTransition, type FormEvent } from 'react';

/**
 * Submit a form to a `useActionState` action WITHOUT React's automatic form
 * reset. With `<form action={…}>`, React 19 clears every field after each
 * submission, so a validation error would wipe what the reader typed. Use for
 * forms that need JavaScript anyway (dialogs) or must keep input on error.
 * The clicked submit button's name/value is included (e.g. `intent`).
 */
export function submitKeepingInput(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => action(formData));
  };
}
