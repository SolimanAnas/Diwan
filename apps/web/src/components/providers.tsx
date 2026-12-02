'use client';

import { Direction } from 'radix-ui';
import type { ReactNode } from 'react';
import { MyLibraryProvider } from './my-library-provider';

/** Client-side context shared by the whole app. Radix primitives follow RTL. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <Direction.Provider dir="rtl">
      <MyLibraryProvider>{children}</MyLibraryProvider>
    </Direction.Provider>
  );
}
