'use client';

import { useEffect, useState } from 'react';
import { useHydrated } from '@/lib/use-hydrated';
import { buttonClass } from './ui/button';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type State =
  | { kind: 'hidden' }
  | { kind: 'installed' }
  | { kind: 'prompt'; event: InstallPromptEvent }
  | { kind: 'ios' };

function iosSafari(): boolean {
  const agent = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(agent) && !/crios|fxios|edgios/i.test(agent);
}

function standalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Offers to install the app on the home screen: the browser's own prompt
 * where there is one (Android, desktop Chrome and Edge), or the steps for
 * Safari on iPhone and iPad. Shows nothing when installing is not possible.
 */
export function InstallApp({ variant = 'block' }: { variant?: 'block' | 'inline' }) {
  // The device is only known in the browser: render nothing until hydrated.
  const hydrated = useHydrated();
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (prompt: Event) => {
      prompt.preventDefault();
      setEvent(prompt as InstallPromptEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  let state: State = { kind: 'hidden' };
  if (hydrated) {
    if (installed || standalone()) state = { kind: 'installed' };
    else if (event) state = { kind: 'prompt', event };
    else if (iosSafari()) state = { kind: 'ios' };
  }

  if (state.kind === 'hidden' || (variant === 'inline' && state.kind === 'installed')) return null;

  if (state.kind === 'installed') {
    return <p className="text-sm text-ink-soft">التطبيق مثبّت على هذا الجهاز.</p>;
  }

  if (state.kind === 'ios') {
    return (
      <p className="text-sm text-ink-soft" data-testid="install-ios">
        لتثبيته على هاتفك: اضغط زر المشاركة في Safari، ثم «إضافة إلى الشاشة الرئيسية».
      </p>
    );
  }

  const install = async () => {
    await state.event.prompt();
    const { outcome } = await state.event.userChoice;
    setEvent(null);
    if (outcome === 'accepted') setInstalled(true);
  };
  return variant === 'inline' ? (
    <button
      type="button"
      onClick={install}
      className="underline-offset-4 hover:text-ink hover:underline"
    >
      ثبّت التطبيق
    </button>
  ) : (
    <div className="space-y-3">
      <p className="text-sm text-ink-soft">
        ثبّته على شاشتك الرئيسية ليفتح كتطبيق، بلا شريط المتصفح.
      </p>
      <button type="button" onClick={install} className={buttonClass()}>
        ثبّت التطبيق
      </button>
    </div>
  );
}
