'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  normalizeArabic,
  TasmeeMatcher,
  type TasmeeScore,
  type TasmeeVerse,
  type TasmeeWord,
} from './matcher';
import { TASMEE_MODEL_URLS, TASMEE_VOCAB_URL, TASMEE_WORKER_URL } from './config';

/** `browser`: the browser's own speech recognition. `offline`: the on-device ONNX model. */
export type TasmeeEngine = 'browser' | 'offline';
export type TasmeeStatus = 'idle' | 'loading' | 'ready' | 'listening' | 'done' | 'error';

export const SAMPLE_RATE = 16_000;
/** Longest stretch of audio sent to the offline model at once. */
const WINDOW_SECONDS = 8;
/** How often a fresh window is transcribed while listening (offline engine). */
const TICK_MS = 1_800;

// Audio worklet that forwards raw mono samples to the page (offline engine).
const WORKLET_SOURCE = `
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor('tasmee-capture', Capture);
`;

export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function recognitionConstructor(): (new () => RecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: new () => RecognitionLike;
    webkitSpeechRecognition?: new () => RecognitionLike;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function resample(input: Float32Array, from: number): Float32Array {
  if (from === SAMPLE_RATE) return input;
  const ratio = from / SAMPLE_RATE;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const at = i * ratio;
    const low = Math.floor(at);
    const high = Math.min(input.length - 1, low + 1);
    const mix = at - low;
    out[i] = (input[low] ?? 0) * (1 - mix) + (input[high] ?? 0) * mix;
  }
  return out;
}

export interface TasmeeSupport {
  browser: boolean;
  offline: boolean;
}

const NO_SUPPORT: TasmeeSupport = { browser: false, offline: false };
let detected: TasmeeSupport | null = null;

function detect(): TasmeeSupport {
  detected ??= {
    browser: recognitionConstructor() !== null,
    offline:
      typeof Worker !== 'undefined' &&
      typeof AudioContext !== 'undefined' &&
      typeof WebAssembly !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia),
  };
  return detected;
}

/** Which recognisers this browser can run. Always "none" on the server, so hydration matches. */
export function useTasmeeSupport(): TasmeeSupport {
  return useSyncExternalStore(
    () => () => {},
    detect,
    () => NO_SUPPORT,
  );
}

interface OfflineSession {
  context: AudioContext;
  stream: MediaStream;
  timer: number;
  chunks: Float32Array[];
  samples: number;
  seq: number;
}

interface BrowserSession {
  recognition: RecognitionLike;
  active: boolean;
  fed: number[];
  restarts: number;
  lastRestart: number;
}

/**
 * Listens through the microphone and aligns what is recited with the given verses, word by word.
 * Two engines: the browser's own recogniser (instant, needs a connection, and Chrome sends the
 * audio to its speech service) or an on-device ONNX model (one-time download, fully private).
 */
export function useTasmee() {
  const support = useTasmeeSupport();
  const [choice, setChoice] = useState<TasmeeEngine | null>(null);
  const engine: TasmeeEngine = choice ?? (support.browser ? 'browser' : 'offline');

  const [rawStatus, setStatus] = useState<TasmeeStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [words, setWords] = useState<TasmeeWord[]>([]);
  const [score, setScore] = useState<TasmeeScore | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // The browser engine needs no preparation, so it is "ready" as soon as it is available.
  const status: TasmeeStatus =
    rawStatus === 'idle' && engine === 'browser' && support.browser ? 'ready' : rawStatus;

  const worker = useRef<Worker | null>(null);
  const modelReady = useRef(false);
  const matcher = useRef(new TasmeeMatcher());
  const offline = useRef<OfflineSession | null>(null);
  const browser = useRef<BrowserSession | null>(null);
  const stopRef = useRef<() => void>(() => {});

  const publish = useCallback(() => {
    setWords(matcher.current.all.map((word) => ({ ...word })));
    setScore(matcher.current.score());
  }, []);

  const feed = useCallback(
    (text: string) => {
      matcher.current.feed(text);
      publish();
      if (matcher.current.finished) stopRef.current();
    },
    [publish],
  );

  const ensureWorker = useCallback((): Worker => {
    if (worker.current) return worker.current;
    const node = new Worker(TASMEE_WORKER_URL, { type: 'module' });
    node.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        type: string;
        progress?: number;
        text?: string;
        message?: string;
      };
      if (data.type === 'loading') setProgress(data.progress ?? 0);
      else if (data.type === 'ready') {
        modelReady.current = true;
        setProgress(1);
        setStatus((current) => (current === 'loading' ? 'ready' : current));
      } else if (data.type === 'transcript') {
        if (data.text) feed(data.text);
      } else if (data.type === 'error') {
        setMessage(data.message ?? 'تعذّر تشغيل نموذج التعرّف.');
        setStatus('error');
      }
    };
    node.onerror = () => {
      setMessage('تعذّر تحميل نموذج التعرّف على الصوت.');
      setStatus('error');
    };
    worker.current = node;
    return node;
  }, [feed]);

  /** Download (first time) and start the offline model. Needs the reader's consent in the UI. */
  const prepare = useCallback(() => {
    if (modelReady.current) {
      setStatus('ready');
      return;
    }
    setMessage(null);
    setStatus('loading');
    setProgress(0);
    ensureWorker().postMessage({
      type: 'init',
      modelUrls: TASMEE_MODEL_URLS,
      vocabUrl: new URL(TASMEE_VOCAB_URL, window.location.href).href,
    });
  }, [ensureWorker]);

  const stop = useCallback(() => {
    const local = offline.current;
    const web = browser.current;
    if (!local && !web) return;
    if (local) {
      offline.current = null;
      window.clearInterval(local.timer);
      local.stream.getTracks().forEach((track) => track.stop());
      void local.context.close();
    }
    if (web) {
      browser.current = null;
      web.active = false;
      web.recognition.onend = null;
      try {
        web.recognition.stop();
      } catch {
        // Already stopped.
      }
    }
    matcher.current.finish();
    publish();
    setStatus('done');
  }, [publish]);

  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  const startBrowser = useCallback(
    (verses: TasmeeVerse[]) => {
      const Recognition = recognitionConstructor();
      if (!Recognition) {
        setMessage('هذا المتصفح لا يدعم التعرّف على الكلام.');
        return;
      }
      matcher.current.load(verses);
      publish();
      const recognition = new Recognition();
      recognition.lang = 'ar-SA';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      const state: BrowserSession = {
        recognition,
        active: true,
        fed: [],
        restarts: 0,
        lastRestart: 0,
      };
      recognition.onresult = (event) => {
        // Interim text grows and may be revised; only newly appended words are fed, once.
        for (let i = 0; i < event.results.length; i += 1) {
          const text = event.results[i]?.[0]?.transcript ?? '';
          const spoken = text.split(/\s+/).filter((word) => normalizeArabic(word));
          const already = state.fed[i] ?? 0;
          if (spoken.length > already) {
            state.fed[i] = spoken.length;
            feed(spoken.slice(already).join(' '));
          }
        }
      };
      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMessage('لم يُسمح باستخدام المايكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.');
          stopRef.current();
        } else if (event.error === 'network') {
          setMessage('تعذّر الاتصال بخدمة التعرّف. جرّب الوضع دون اتصال.');
          stopRef.current();
        }
      };
      recognition.onend = () => {
        if (!state.active) return;
        // Chrome ends a session after a pause; start another unless it keeps failing at once.
        const now = Date.now();
        state.restarts = now - state.lastRestart < 5_000 ? state.restarts + 1 : 0;
        state.lastRestart = now;
        if (state.restarts >= 3) {
          stopRef.current();
          return;
        }
        state.fed = [];
        try {
          recognition.start();
        } catch {
          stopRef.current();
        }
      };
      browser.current = state;
      try {
        recognition.start();
        setStatus('listening');
      } catch {
        browser.current = null;
        setMessage('تعذّر بدء التعرّف على الكلام.');
      }
    },
    [feed, publish],
  );

  const startOffline = useCallback(
    async (verses: TasmeeVerse[]) => {
      if (!modelReady.current) return;
      matcher.current.load(verses);
      publish();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
        });
        const context = new AudioContext();
        const moduleUrl = URL.createObjectURL(
          new Blob([WORKLET_SOURCE], { type: 'application/javascript' }),
        );
        await context.audioWorklet.addModule(moduleUrl);
        URL.revokeObjectURL(moduleUrl);
        const source = context.createMediaStreamSource(stream);
        const capture = new AudioWorkletNode(context, 'tasmee-capture');
        const sink = context.createGain();
        sink.gain.value = 0;
        source.connect(capture).connect(sink).connect(context.destination);

        const state: OfflineSession = { context, stream, timer: 0, chunks: [], samples: 0, seq: 0 };
        const maxSamples = WINDOW_SECONDS * SAMPLE_RATE;
        capture.port.onmessage = (event: MessageEvent<Float32Array>) => {
          const chunk = resample(event.data, context.sampleRate);
          state.chunks.push(chunk);
          state.samples += chunk.length;
          while (state.samples - (state.chunks[0]?.length ?? 0) >= maxSamples) {
            state.samples -= state.chunks.shift()?.length ?? 0;
          }
        };
        state.timer = window.setInterval(() => {
          if (state.samples < SAMPLE_RATE) return; // wait for the first second
          const audio = new Float32Array(state.samples);
          let offset = 0;
          for (const chunk of state.chunks) {
            audio.set(chunk, offset);
            offset += chunk.length;
          }
          state.seq += 1;
          worker.current?.postMessage({ type: 'transcribe', audio, seq: state.seq }, [
            audio.buffer,
          ]);
        }, TICK_MS);
        offline.current = state;
        setStatus('listening');
      } catch (error) {
        const name = (error as { name?: string } | null)?.name;
        setMessage(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'لم يُسمح باستخدام المايكروفون. اسمح به من إعدادات المتصفح ثم أعد المحاولة.'
            : 'تعذّر الوصول إلى المايكروفون.',
        );
        setStatus('ready');
      }
    },
    [publish],
  );

  const start = useCallback(
    async (verses: TasmeeVerse[]) => {
      if (offline.current || browser.current) return;
      setMessage(null);
      if (engine === 'browser') startBrowser(verses);
      else await startOffline(verses);
    },
    [engine, startBrowser, startOffline],
  );

  const reset = useCallback(() => {
    matcher.current.load([]);
    setWords([]);
    setScore(null);
    setStatus('idle');
  }, []);

  const chooseEngine = useCallback((next: TasmeeEngine) => {
    if (offline.current || browser.current) return;
    setMessage(null);
    setChoice(next);
    setStatus(next === 'offline' && !modelReady.current ? 'idle' : 'ready');
  }, []);

  useEffect(
    () => () => {
      const local = offline.current;
      if (local) {
        window.clearInterval(local.timer);
        local.stream.getTracks().forEach((track) => track.stop());
        void local.context.close();
      }
      const web = browser.current;
      if (web) {
        web.active = false;
        web.recognition.onend = null;
        try {
          web.recognition.stop();
        } catch {
          // Already stopped.
        }
      }
      worker.current?.terminate();
      worker.current = null;
      modelReady.current = false;
    },
    [],
  );

  return {
    support,
    engine,
    chooseEngine,
    status,
    progress,
    words,
    score,
    message,
    prepare,
    start,
    stop,
    reset,
  };
}
