'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  TASMEE_MODEL_CACHE,
  TASMEE_MODEL_URLS,
  TASMEE_VOCAB_URL,
  TASMEE_WORKER_URL,
} from './config';
import {
  recognitionConstructor,
  resample,
  SAMPLE_RATE,
  useTasmeeSupport,
  type RecognitionLike,
  type TasmeeEngine,
} from './use-tasmee';
import { findPause, withHemistichBreak } from './pause';

/** The reader's choice for turning a duel recording into text: an engine, or `off` (type it). */
export type DictationChoice = TasmeeEngine | 'off';
export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

const CHOICE_KEY = 'duel.speechEngine';
const CHOICE_EVENT = 'duel-speech-engine';
/** How long to wait for the browser recogniser to hand over its last words after stopping. */
const BROWSER_SETTLE_MS = 1_500;
/** How long an on-device transcription may take before the reader just types. */
const OFFLINE_TIMEOUT_MS = 30_000;

/** The on-device model is already stored on this device (so choosing it needs no download). */
export async function modelCached(): Promise<boolean> {
  try {
    if (typeof caches === 'undefined' || !(await caches.has(TASMEE_MODEL_CACHE))) return false;
    const cache = await caches.open(TASMEE_MODEL_CACHE);
    return Boolean(await cache.match(TASMEE_MODEL_URLS[0] ?? ''));
  } catch {
    return false;
  }
}

function subscribeChoice(onChange: () => void) {
  window.addEventListener(CHOICE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHOICE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readChoice(): DictationChoice | null {
  try {
    const value = window.localStorage.getItem(CHOICE_KEY);
    return value === 'browser' || value === 'offline' || value === 'off' ? value : null;
  } catch {
    return null;
  }
}

interface BrowserSession {
  recognition: RecognitionLike;
  active: boolean;
  /** The recording is paused: the recogniser stopped, and restarts on resume. */
  paused: boolean;
  /** Phrases of sessions Chrome already ended (it stops after a pause; we restart). */
  done: string[];
  /** Latest phrases of the running session, interim words included. */
  current: string[];
  ended: Promise<void>;
  markEnded: () => void;
}

/**
 * Turns one duel recording into text, without knowing which verse it is.
 *
 * - `browser`: the browser's own recogniser listens alongside the recorder (instant; in Chrome
 *   the audio goes to Google's speech service). Call `begin()` when recording starts.
 * - `offline`: the on-device model (the poem page's تسميع model) transcribes the finished clip.
 *   Fully private; a one-time download of about 131 MB, prepared with `prepare()`.
 *
 * The text is only ever a suggestion: the duel sends it as the player's own correction, so the
 * opponent still reviews it. A failure yields an empty string, and the player types instead.
 */
export function useDictation({ autoPrepare = true }: { autoPrepare?: boolean } = {}) {
  const support = useTasmeeSupport();
  const stored = useSyncExternalStore(subscribeChoice, readChoice, () => null);
  const choice: DictationChoice | null =
    stored === 'browser' && !support.browser
      ? null
      : stored === 'offline' && !support.offline
        ? null
        : stored;

  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle');
  const [progress, setProgress] = useState(0);
  const worker = useRef<Worker | null>(null);
  const waiting = useRef(new Map<number, (text: string) => void>());
  const seq = useRef(0);
  const browser = useRef<BrowserSession | null>(null);
  const ready = useRef(false);

  const choose = useCallback((next: DictationChoice | null) => {
    try {
      if (next) window.localStorage.setItem(CHOICE_KEY, next);
      else window.localStorage.removeItem(CHOICE_KEY);
    } catch {
      // Storage can be blocked; the choice then lasts until the page is closed.
    }
    window.dispatchEvent(new Event(CHOICE_EVENT));
  }, []);

  const failAll = useCallback(() => {
    for (const resolve of waiting.current.values()) resolve('');
    waiting.current.clear();
  }, []);

  // Drop a worker that failed to load, so `prepare()` can try again.
  const unload = useCallback((status: ModelStatus) => {
    worker.current?.terminate();
    worker.current = null;
    ready.current = false;
    setModelStatus(status);
  }, []);

  /** Load the on-device model (downloaded once, then served from the browser cache). */
  const prepare = useCallback(() => {
    if (worker.current) return;
    const node = new Worker(TASMEE_WORKER_URL, { type: 'module' });
    node.onmessage = (event: MessageEvent) => {
      const data = event.data as { type: string; progress?: number; text?: string; seq?: number };
      if (data.type === 'loading') setProgress(data.progress ?? 0);
      else if (data.type === 'ready') {
        setProgress(1);
        ready.current = true;
        setModelStatus('ready');
      } else if (data.type === 'transcript') {
        const resolve = waiting.current.get(data.seq ?? -1);
        waiting.current.delete(data.seq ?? -1);
        resolve?.(data.text ?? '');
      } else if (data.type === 'error') {
        failAll();
        if (!ready.current) unload('error');
      }
    };
    node.onerror = () => {
      failAll();
      unload('error');
    };
    worker.current = node;
    setModelStatus('loading');
    setProgress(0);
    node.postMessage({
      type: 'init',
      modelUrls: TASMEE_MODEL_URLS,
      vocabUrl: new URL(TASMEE_VOCAB_URL, window.location.href).href,
    });
  }, [failAll, unload]);

  // A reader who chose the on-device model has agreed to its download: load it with the room.
  // Pages that only offer the download (autoPrepare off) load it when the reader asks.
  useEffect(() => {
    if (autoPrepare && choice === 'offline') prepare();
  }, [autoPrepare, choice, prepare]);

  /** Recording started: the browser engine listens alongside it. */
  const begin = useCallback(() => {
    if (choice !== 'browser' || browser.current?.active) return;
    const Recognition = recognitionConstructor();
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = 'ar-SA';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    let markEnded = () => {};
    const ended = new Promise<void>((resolve) => {
      markEnded = resolve;
    });
    const session: BrowserSession = {
      recognition,
      active: true,
      paused: false,
      done: [],
      current: [],
      ended,
      markEnded,
    };
    recognition.onresult = (event) => {
      // Each result is a phrase: the recogniser starts a new one after a pause.
      session.current = Array.from(event.results, (result) => result[0]?.transcript ?? '');
    };
    recognition.onerror = () => {
      // No microphone for the recogniser, no network, or nothing heard: the player types.
      session.active = false;
    };
    recognition.onend = () => {
      session.done.push(...session.current);
      session.current = [];
      if (session.paused) return;
      if (session.active) {
        try {
          recognition.start();
          return;
        } catch {
          session.active = false;
        }
      }
      session.markEnded();
    };
    browser.current = session;
    try {
      recognition.start();
    } catch {
      browser.current = null;
    }
  }, [choice]);

  /** Stop listening (recording ended or was abandoned). */
  const end = useCallback(() => {
    const session = browser.current;
    if (!session?.active) return;
    session.active = false;
    if (session.paused) {
      session.paused = false;
      session.markEnded();
      return;
    }
    try {
      session.recognition.stop();
    } catch {
      session.markEnded();
    }
  }, []);

  /** The recording paused: stop listening, keeping what was heard so far. */
  const pause = useCallback(() => {
    const session = browser.current;
    if (!session?.active || session.paused) return;
    session.paused = true;
    try {
      session.recognition.stop();
    } catch {
      // Already stopped.
    }
  }, []);

  /** The recording resumed: listen again (a new phrase begins, as after any pause). */
  const resume = useCallback(() => {
    const session = browser.current;
    if (!session?.active || !session.paused) return;
    session.paused = false;
    try {
      session.recognition.start();
    } catch {
      session.active = false;
      session.markEnded();
    }
  }, []);

  /** The recording was cancelled: stop listening and forget it. */
  const discard = useCallback(() => {
    end();
    browser.current = null;
  }, [end]);

  /** One stretch of 16 kHz audio through the on-device model ('' on failure or timeout). */
  const runModel = useCallback(async (audio: Float32Array): Promise<string> => {
    const node = worker.current;
    if (!node || audio.length < SAMPLE_RATE / 2) return '';
    seq.current += 1;
    const id = seq.current;
    const text = new Promise<string>((resolve) => waiting.current.set(id, resolve));
    node.postMessage({ type: 'transcribe', audio, seq: id }, [audio.buffer]);
    return Promise.race([
      text,
      new Promise<string>((resolve) => setTimeout(() => resolve(''), OFFLINE_TIMEOUT_MS)),
    ]);
  }, []);

  /** A short clip (a spoken search) through the on-device model, as one line; '' on failure. */
  const recognize = useCallback(
    async (clip: Blob): Promise<string> => {
      if (!ready.current) return '';
      try {
        const context = new AudioContext();
        const decoded = await context.decodeAudioData(await clip.arrayBuffer());
        void context.close();
        const text = await runModel(resample(decoded.getChannelData(0), decoded.sampleRate));
        return text.replace(/\s+/gu, ' ').trim();
      } catch {
        return '';
      }
    },
    [runModel],
  );

  /**
   * The text of a finished recording, or '' when nothing was recognised. A pause between the
   * hemistichs becomes a line break (صدر, then عجز on the next line).
   */
  const transcribe = useCallback(
    async (clip: Blob): Promise<string> => {
      if (choice !== 'browser' && (choice !== 'offline' || modelStatus !== 'ready')) return '';
      let audio: Float32Array | null = null;
      try {
        const context = new AudioContext();
        const decoded = await context.decodeAudioData(await clip.arrayBuffer());
        void context.close();
        audio = resample(decoded.getChannelData(0), decoded.sampleRate);
      } catch {
        // Undecodable here: the browser engine still has its text; the model has nothing.
      }
      const pause = audio ? findPause(audio, SAMPLE_RATE) : null;

      if (choice === 'browser') {
        const session = browser.current;
        if (!session) return '';
        end();
        await Promise.race([
          session.ended,
          new Promise((resolve) => setTimeout(resolve, BROWSER_SETTLE_MS)),
        ]);
        browser.current = null;
        return withHemistichBreak([...session.done, ...session.current], pause?.fraction ?? null);
      }
      if (!audio) return '';
      try {
        if (!pause) return withHemistichBreak([await runModel(audio)], null);
        // Each hemistich on its own, so the break falls exactly at the pause.
        const sadr = await runModel(audio.slice(0, pause.sample));
        const ajuz = await runModel(audio.slice(pause.sample));
        return [sadr, ajuz]
          .map((part) => part.replace(/\s+/gu, ' ').trim())
          .filter(Boolean)
          .join('\n');
      } catch {
        return '';
      }
    },
    [choice, end, modelStatus, runModel],
  );

  useEffect(
    () => () => {
      const session = browser.current;
      if (session) {
        session.active = false;
        session.recognition.onend = null;
        try {
          session.recognition.stop();
        } catch {
          // Already stopped.
        }
      }
      failAll();
      worker.current?.terminate();
      worker.current = null;
    },
    [failAll],
  );

  return {
    support,
    choice,
    choose,
    modelStatus,
    progress,
    prepare,
    begin,
    end,
    pause,
    resume,
    discard,
    transcribe,
    recognize,
    /** Dictation will run for the next recording. */
    active: choice === 'browser' || (choice === 'offline' && modelStatus === 'ready'),
  };
}

export type Dictation = ReturnType<typeof useDictation>;
