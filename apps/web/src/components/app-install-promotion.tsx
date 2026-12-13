'use client';

import type { ReactNode } from 'react';
import { useDiwanInstallation } from '@/lib/use-diwan-installation';

export function AppInstallPromotion({ children }: { children: ReactNode }) {
  return useDiwanInstallation() === 'browser' ? children : null;
}
