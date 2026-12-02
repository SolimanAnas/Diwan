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
  if (!library) return <p className="p-10 text-center text-ink-soft">جارٍ تحميل المكتبة…</p>;
  return <>{children(library)}</>;
}
