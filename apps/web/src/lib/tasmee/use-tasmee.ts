'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { TasmeeMatcher, type TasmeeScore, type TasmeeVerse, type TasmeeWord } from './matcher';
import { TASMEE_MODEL_URLS, TASMEE_VOCAB_URL, TASMEE_WORKER_URL } from './config';

export type TasmeeStatus = 'idle' | 'loading' | 'ready' | 'listening' | 'done' | 'error';

const SAMPLE_RATE = 16_000;
/** Longest stretch of audio sent to the model at once. */
const WINDOW_SECONDS = 8;
/** How often a fresh window is transcribed while listening. */
const TICK_MS = 1_800;

// Audio worklet that forwards raw mono samples to the page.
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

function resample(input: Float32Array, from: number): Float32Array {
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

export function tasmeeSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof AudioContext !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof WebAssembly !== 'undefined'
  );
}

/**
 * Listens through the microphone and aligns what is recited with the given verses, word by word,
 * using an on-device speech model. Audio never leaves the browser.
 */
export function useTasmee() {
  const [status, setStatus] = useState<TasmeeStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [words, setWords] = useState<TasmeeWord[]>([]);
  const [score, setScore] = useState<TasmeeScore | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const worker = useRef<Worker | null>(null);
  const ready = useRef(false);
  const matcher = useRef(new TasmeeMatcher());
  const session = useRef<{
    context: AudioContext;
    stream: MediaStream;
    timer: number;
    chunks: Float32Array[];
    samples: number;
    seq: number;
  } | null>(null);

  const stopRef = useRef<() => void>(() => {});

  const publish = useCallback(() => {
    setWords(matcher.current.all.map((word) => ({ ...word })));
    setScore(matcher.current.score());
  }, []);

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
        ready.current = true;
        setProgress(1);
        setStatus((current) => (current === 'loading' ? 'ready' : current));
      } else if (data.type === 'transcript') {
        if (data.text) {
          matcher.current.feed(data.text);
          publish();
          if (matcher.current.finished) stopRef.current();
        }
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
  }, [publish]);

  /** Download (first time) and start the model. Needs the reader's consent in the UI. */
  const prepare = useCallback(() => {
    if (ready.current) {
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
    const current = session.current;
    if (!current) return;
    session.current = null;
    window.clearInterval(current.timer);
    current.stream.getTracks().forEach((track) => track.stop());
    void current.context.close();
    matcher.current.finish();
    publish();
    setStatus('done');
  }, [publish]);
  useEffect(() => {
    stopRef.current = stop;
  }, [stop]);

  const start = useCallback(
    async (verses: TasmeeVerse[]) => {
      if (!ready.current || session.current) return;
      setMessage(null);
      matcher.current.load(verses);
      publish();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
        });
        const context = new AudioContext();
        const blob = new Blob([WORKLET_SOURCE], { type: 'application/javascript' });
        const moduleUrl = URL.createObjectURL(blob);
        await context.audioWorklet.addModule(moduleUrl);
        URL.revokeObjectURL(moduleUrl);
        const source = context.createMediaStreamSource(stream);
        const capture = new AudioWorkletNode(context, 'tasmee-capture');
        const sink = context.createGain();
        sink.gain.value = 0;
        source.connect(capture).connect(sink).connect(context.destination);

        const state = {
          context,
          stream,
          timer: 0,
          chunks: [] as Float32Array[],
          samples: 0,
          seq: 0,
        };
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
          const window8 = new Float32Array(state.samples);
          let offset = 0;
          for (const chunk of state.chunks) {
            window8.set(chunk, offset);
            offset += chunk.length;
          }
          state.seq += 1;
          worker.current?.postMessage({ type: 'transcribe', audio: window8, seq: state.seq }, [
            window8.buffer,
          ]);
        }, TICK_MS);
        session.current = state;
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

  const reset = useCallback(() => {
    matcher.current.load([]);
    setWords([]);
    setScore(null);
    setStatus(ready.current ? 'ready' : 'idle');
  }, []);

  useEffect(
    () => () => {
      const current = session.current;
      if (current) {
        window.clearInterval(current.timer);
        current.stream.getTracks().forEach((track) => track.stop());
        void current.context.close();
      }
      worker.current?.terminate();
      worker.current = null;
      ready.current = false;
    },
    [],
  );

  return { status, progress, words, score, message, prepare, start, stop, reset };
}
