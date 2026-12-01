'use client';

import { Direction } from 'radix-ui';
import type { ReactNode } from 'react';

/** Client-side context shared by the whole app. Radix primitives follow RTL. */
export function Providers({ children }: { children: ReactNode }) {
  return <Direction.Provider dir="rtl">{children}</Direction.Provider>;
}
