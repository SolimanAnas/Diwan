'use client';

import type { ComponentProps } from 'react';

/**
 * A native select that submits its form on change. Without JavaScript the
 * form's own submit button still works.
 */
export function FilterSelect(props: ComponentProps<'select'>) {
  return (
    <select
      {...props}
      onChange={(event) => {
        props.onChange?.(event);
        event.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
