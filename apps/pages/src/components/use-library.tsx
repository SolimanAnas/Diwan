'use client';

import { useEffect, useState } from 'react';
import { loadLibrary, type ClientLibrary } from '@/lib/client/library';

/** The library, once it has loaded (it is one static file, stored for offline use). */
export function useLibrary(): { library: ClientLibrary | null; failed: boolean } {
  const [library, setLibrary] = useState<ClientLibrary | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadLibrary()
      .then((value) => live && setLibrary(value))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  return { library, failed };
}

export function LibraryGate({
  children,
}: {
  children: (library: ClientLibrary) => React.ReactNode;
}) {
  const { library, failed } = useLibrary();
  if (failed) {
    return (
      <p className="p-10 text-center text-danger">
        تعذّر تحميل المكتبة. أعد المحاولة حين يعود الاتصال.
      </p>
    );
  }
  if (!library) {
    return (
      <div
        role="status"
        aria-label="جارٍ تحميل المكتبة"
        className="mx-auto w-full max-w-2xl space-y-5 px-4 pb-10 pt-4 sm:px-6"
      >
        <div className="skeleton h-9 w-40" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-28 w-full" />
        <div className="skeleton h-28 w-full" />
      </div>
    );
  }
  return <>{children(library)}</>;
}
