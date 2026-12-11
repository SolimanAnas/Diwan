'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { formatInteger } from '@/lib/format';
import { TASMEE_MODEL_MB } from '@/lib/tasmee/config';
import { modelCached, useDictation } from '@/lib/tasmee/use-dictation';

const LATER_KEY = 'duel.voiceModelPrompt';
const LATER_EVENT = 'duel-voice-model-prompt';

function subscribeLater(onChange: () => void) {
  window.addEventListener(LATER_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(LATER_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readLater(): boolean {
  try {
    return window.localStorage.getItem(LATER_KEY) === 'later';
  } catch {
    return false;
  }
}

/**
 * Asked before a reader's first duel: download the on-device voice model, so their recitation is
 * recognised as well as it can be (and never leaves the device). Shown once per device; «لاحقًا»
 * hides it, and the duel room still offers the same choice at the first recording.
 */
export function VoiceModelPrompt({ className = '' }: { className?: string }) {
  const dictation = useDictation({ autoPrepare: false });
  const { support, choice, choose, prepare, modelStatus, progress } = dictation;
  const later = useSyncExternalStore(subscribeLater, readLater, () => true);
  const [cached, setCached] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void modelCached().then((value) => {
      if (alive) setCached(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  const accept = useCallback(() => {
    choose('offline');
    prepare();
  }, [choose, prepare]);

  const postpone = useCallback(() => {
    try {
      window.localStorage.setItem(LATER_KEY, 'later');
    } catch {
      // Storage can be blocked; the prompt then returns on the next visit.
    }
    window.dispatchEvent(new Event(LATER_EVENT));
  }, []);

  if (!support.offline || choice === 'off') return null;

  const percent = formatInteger(Math.round(progress * 100));
  let body: React.ReactNode;
  if (modelStatus === 'loading') {
    body = (
      <>
        <p className="text-sm font-medium">نحمّل نموذج التعرّف على الصوت… {percent}٪</p>
        <div
          role="progressbar"
          aria-label="تنزيل نموذج التعرّف على الصوت"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-line/60"
        >
          <div
            className="h-full rounded-full bg-gilt transition-[width] duration-300"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-ink-soft">أبقِ هذه الصفحة مفتوحة حتى يكتمل التنزيل.</p>
      </>
    );
  } else if (modelStatus === 'ready') {
    body = (
      <p className="text-sm font-medium" role="status">
        النموذج جاهز. سنحوّل إلقاءك إلى نص على جهازك.
      </p>
    );
  } else if (modelStatus === 'error') {
    body = (
      <>
        <p className="text-sm font-medium">تعذّر تحميل نموذج التعرّف على الصوت.</p>
        <div className="mt-2.5 flex gap-2">
          <Button onClick={prepare} className="min-h-10 px-4 text-sm">
            أعد المحاولة
          </Button>
          <Button variant="quiet" onClick={postpone} className="min-h-10 text-sm">
            لاحقًا
          </Button>
        </div>
      </>
    );
  } else {
    // Nothing to ask once the reader's chosen model is on the device, or they said «later».
    if (later || cached === null || (cached && choice === 'offline')) return null;
    body = (
      <>
        <p className="text-sm font-semibold">لأدقّ تعرّف على إلقائك، حمّل نموذج الصوت</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
          {cached
            ? 'النموذج محفوظ على جهازك: فعّله ليحوّل إلقاءك إلى نص دون إرسال صوتك لأحد.'
            : `يحوّل إلقاءك إلى نص على جهازك دون إرسال صوتك لأحد. تنزيل مرة واحدة بحجم نحو ${formatInteger(TASMEE_MODEL_MB)} ميغابايت، والأفضل أن تكون على شبكة واي فاي.`}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <Button onClick={accept} className="min-h-10 px-4 text-sm">
            {cached ? 'فعّل النموذج' : 'نزّل النموذج'}
          </Button>
          <Button variant="quiet" onClick={postpone} className="min-h-10 text-sm">
            لاحقًا
          </Button>
        </div>
      </>
    );
  }

  return (
    <section
      aria-label="نموذج التعرّف على الصوت"
      data-testid="voice-model-prompt"
      className={`rounded-(--radius-sheet) border border-line bg-surface p-3.5 ${className}`}
    >
      {body}
    </section>
  );
}
