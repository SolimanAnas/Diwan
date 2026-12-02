'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';

/** Reads one query parameter (static pages cannot have dynamic paths for things made in the browser). */
function Inner({
  name,
  children,
}: {
  name: string;
  children: (value: string | null) => ReactNode;
}) {
  const params = useSearchParams();
  return <>{children(params.get(name))}</>;
}

export function WithQuery({
  name,
  children,
}: {
  name: string;
  children: (value: string | null) => ReactNode;
}) {
  return (
    <Suspense fallback={<p className="p-10 text-center text-ink-soft">جارٍ التحميل…</p>}>
      <Inner name={name}>{children}</Inner>
    </Suspense>
  );
}
