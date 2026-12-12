'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  recognitionConstructor,
  type RecognitionLike,
  useTasmeeSupport,
} from '@/lib/tasmee/use-tasmee';
import { useDictation } from '@/lib/tasmee/use-dictation';

type Phase = 'idle' | 'preparing' | 'listening' | 'thinking';

/** Longest spoken search the on-device model listens to. */
const OFFLINE_MAX_MS = 8_000;

interface SpeechResultLike {
  isFinal: boolean;
  0?: { transcript: string };
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'لم يُسمح باستخدام المايكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.',
  'service-not-allowed':
    'لم يُسمح باستخدام المايكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.',
  'no-speech': 'لم نسمع شيئًا. اضغط المايكروفون وأعد المحاولة.',
  'audio-capture': 'لم نجد مايكروفونًا يعمل.',
  network: 'تعذّر الاتصال بخدمة التعرّف على الصوت.',
};

/**
 * A microphone inside the library's search field, as in Google's: tap, say a verse, a poet or a
 * poem, and the search runs. The browser's own recogniser listens by default (live words appear
 * in the field); a reader who chose the on-device model in the duels gets that one instead, so
 * their voice stays on the device. Without either, there is no button.
 */
export function VoiceSearchButton({ inputId }: { inputId: string }) {
  const support = useTasmeeSupport();
  const dictation = useDictation({ autoPrepare: false });
  const { choice, prepare, recognize, modelStatus } = dictation;
  // `support` is empty on the server and the first client render, so both render no button.
  const offlineChosen =
    choice === 'offline' && support.offline && typeof MediaRecorder !== 'undefined';
  const engine: 'offline' | 'browser' | null = offlineChosen
    ? 'offline'
    : support.browser
      ? 'browser'
      : null;

  const [phase, setPhase] = useState<Phase>('idle');
  const [note, setNote] = useState<string | null>(null);
  const recognition = useRef<RecognitionLike | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const stopTimer = useRef(0);

  const field = useCallback(
    () => document.getElementById(inputId) as HTMLInputElement | null,
    [inputId],
  );

  const release = useCallback(() => {
    window.clearTimeout(stopTimer.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    recorder.current = null;
    const live = recognition.current;
    recognition.current = null;
    if (live) {
      live.onresult = null;
      live.onerror = null;
      live.onend = null;
      try {
        live.stop();
      } catch {
        // Already stopped.
      }
    }
  }, []);

  useEffect(() => release, [release]);

  const finish = useCallback(
    (text: string) => {
      release();
      setPhase('idle');
      const input = field();
      const query = text.trim();
      if (!input || !query) {
        setNote((current) => current ?? 'لم نتبيّن ما قلت. اضغط المايكروفون وأعد المحاولة.');
        return;
      }
      input.value = query;
      setNote(null);
      input.form?.requestSubmit();
    },
    [field, release],
  );

  const fail = useCallback(
    (message: string) => {
      release();
      setPhase('idle');
      setNote(message);
    },
    [release],
  );

  const listenInBrowser = useCallback(() => {
    const Recognition = recognitionConstructor();
    if (!Recognition) return fail('هذا المتصفح لا يدعم البحث بالصوت.');
    const live = new Recognition();
    live.lang = 'ar-SA';
    live.continuous = false;
    live.interimResults = true;
    live.maxAlternatives = 1;
    let heard = '';
    live.onresult = (event) => {
      const results = Array.from(event.results as unknown as ArrayLike<SpeechResultLike>);
      heard = results.map((result) => result[0]?.transcript ?? '').join(' ');
      const input = field();
      if (input) input.value = heard;
    };
    live.onerror = (event) => {
      fail(ERRORS[event.error] ?? 'تعذّر التعرّف على الصوت.');
    };
    live.onend = () => {
      // The recogniser stops by itself once the reader stops talking.
      if (recognition.current === live) finish(heard);
    };
    recognition.current = live;
    try {
      live.start();
      setPhase('listening');
    } catch {
      fail('تعذّر بدء الاستماع.');
    }
  }, [fail, field, finish]);

  const listenOnDevice = useCallback(async () => {
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      stream.current = media;
      const chunks: Blob[] = [];
      const node = new MediaRecorder(media);
      node.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      node.onstop = () => {
        const clip = new Blob(chunks, { type: node.mimeType });
        media.getTracks().forEach((track) => track.stop());
        stream.current = null;
        recorder.current = null;
        setPhase('thinking');
        void recognize(clip).then(finish);
      };
      recorder.current = node;
      node.start();
      setPhase('listening');
      stopTimer.current = window.setTimeout(() => {
        if (node.state === 'recording') node.stop();
      }, OFFLINE_MAX_MS);
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      fail(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? ERRORS['not-allowed']!
          : 'تعذّر الوصول إلى المايكروفون.',
      );
    }
  }, [fail, finish, recognize]);

  // The on-device model loads (from the device's storage) the first time the mic is tapped.
  useEffect(() => {
    if (phase !== 'preparing') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- continues the tap once the model loads
    if (modelStatus === 'ready') void listenOnDevice();
    else if (modelStatus === 'error') fail('تعذّر تحميل نموذج التعرّف على الصوت.');
  }, [phase, modelStatus, listenOnDevice, fail]);

  if (!engine) return null;

  function toggle() {
    setNote(null);
    if (phase === 'thinking' || phase === 'preparing') return;
    if (phase === 'listening') {
      // Tapping again ends the listening early.
      if (recorder.current?.state === 'recording') recorder.current.stop();
      else recognition.current?.stop();
      return;
    }
    if (engine === 'browser') {
      listenInBrowser();
      return;
    }
    if (modelStatus === 'ready') void listenOnDevice();
    else {
      setPhase('preparing');
      prepare();
    }
  }

  const listening = phase === 'listening';
  const busy = phase === 'preparing' || phase === 'thinking';
  const status =
    phase === 'listening'
      ? 'أصغي إليك… قل بيتًا أو اسم شاعر'
      : phase === 'preparing'
        ? 'نجهّز نموذج التعرّف على جهازك…'
        : phase === 'thinking'
          ? 'نحوّل صوتك إلى نص…'
          : note;

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-label={listening ? 'أوقف الاستماع' : 'ابحث بالصوت'}
        aria-pressed={listening}
        aria-busy={busy || undefined}
        data-testid="voice-search"
        className={`absolute end-[min(0.25rem,4px)] top-1/2 grid size-[min(2.25rem,44px)] -translate-y-1/2 place-items-center rounded-full transition-colors ${
          listening ? 'bg-rubric/15 text-rubric' : 'text-ink hover:bg-selected'
        } ${busy ? 'opacity-60' : ''}`}
      >
        {listening ? (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-rubric/20 motion-safe:animate-ping"
          />
        ) : null}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="relative size-5 fill-none stroke-current"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
        </svg>
      </button>
      <p
        role="status"
        aria-live="polite"
        data-testid="voice-search-status"
        className={
          status
            ? 'absolute end-0 top-full z-10 mt-1.5 max-w-full rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-soft shadow-sm'
            : 'sr-only'
        }
      >
        {status}
      </p>
    </>
  );
}
