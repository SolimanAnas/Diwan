'use client';

import { useSyncExternalStore } from 'react';
import { ANDROID_PACKAGE } from './site-info';

type Installation = 'checking' | 'installed' | 'browser';
type InstallNavigator = Navigator & {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<{ platform: string; id?: string; url?: string }[]>;
};

let installation: Installation = 'checking';
let started = false;
const listeners = new Set<() => void>();

function setInstallation(next: Installation) {
  if (installation === next) return;
  installation = next;
  for (const listener of listeners) listener();
}

export function markDiwanInstalled() {
  setInstallation('installed');
}

async function checkInstallation() {
  const device = navigator as InstallNavigator;
  if (
    device.standalone ||
    window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches ||
    document.referrer.startsWith(`android-app://${ANDROID_PACKAGE}/`) ||
    document.referrer === `android-app://${ANDROID_PACKAGE}`
  ) {
    markDiwanInstalled();
    return;
  }

  try {
    const apps = await device.getInstalledRelatedApps?.();
    const manifestUrl = new URL('/manifest.webmanifest', location.origin).href;
    if (
      apps?.some(
        (app) =>
          (app.platform === 'play' && app.id === ANDROID_PACKAGE) ||
          (app.platform === 'webapp' && app.url === manifestUrl),
      )
    ) {
      markDiwanInstalled();
      return;
    }
  } catch {
    // Some browsers restrict installation detection.
  }

  if (installation === 'checking') setInstallation('browser');
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    window.addEventListener('appinstalled', markDiwanInstalled);
    void checkInstallation();
  }
  return () => listeners.delete(listener);
}

export function useDiwanInstallation(): Installation {
  return useSyncExternalStore(
    subscribe,
    () => installation,
    () => 'checking',
  );
}
