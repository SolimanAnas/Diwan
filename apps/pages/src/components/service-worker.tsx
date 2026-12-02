'use client';

import { useEffect } from 'react';
import { withBase } from '@/lib/paths';

/**
 * Registers the service worker (generated at build time, see
 * scripts/service-worker.mjs) in production builds; removes it in development.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV === 'production') {
      navigator.serviceWorker
        .register(withBase('/sw.js'), { scope: withBase('/') })
        .catch(() => {});
    } else {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((r) => void r.unregister()));
    }
  }, []);
  return null;
}
