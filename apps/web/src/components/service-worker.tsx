'use client';

import { useEffect } from 'react';

/**
 * Registers the service worker (public/sw.js) in production builds. In
 * development any earlier registration is removed, so cached assets never
 * hide code changes. Set NEXT_PUBLIC_DISABLE_SERVICE_WORKER=1 to turn it off.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const enabled =
      process.env.NODE_ENV === 'production' &&
      process.env.NEXT_PUBLIC_DISABLE_SERVICE_WORKER !== '1';
    if (enabled) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    } else {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((r) => void r.unregister()));
    }
  }, []);
  return null;
}
