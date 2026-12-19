'use client';

import { useEffect, useRef, useState } from 'react';
import { AudioPlayer } from '@/components/audio-player';
import { Button } from '@/components/ui/button';
import { formatInteger } from '@/lib/format';

/** Preferred containers, in order. Safari records MP4; Chrome and Firefox Opus. */
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];

type Status = 'idle' | 'starting' | 'recording' | 'recorded' | 'sending';

/** What an upload endpoint answers: ok, or a message (and an optional error code). */
export type UploadAnswer = { ok: boolean; message?: string; code?: string };

interface RecorderProps<T extends UploadAnswer> {
  /** Upload URL (multipart: `audio`, `durationMs`, plus `fields`). */
  endpoint: string;
  fields?: Record<string, string>;
  maxSeconds: number;
  maxBytes: number;
  sendLabel?: string;
  onResult: (result: T) => void;
  /** Awaited before the microphone opens (e.g. let a cue finish so it is not recorded). */
  beforeStart?: () => Promise<void>;
  /** The microphone opened (`true`) or closed (`false`; `recorded` when a clip was kept). */
  onActiveChange?: (active: boolean, recorded: boolean) => void;
  /** A clip was recorded and kept (before it is sent), e.g. to transcribe it on the device. */
  onClip?: (clip: Blob) => void;
}

/** A recorded clip, ready to listen back to or send. */
export interface RecordedClip {
  blob: Blob;
  url: string;
  durationMs: number;
}

/** Upload one clip (multipart: `audio`, `durationMs`, plus `fields`) and read the answer. */
export async function uploadRecording<T extends UploadAnswer>(
  endpoint: string,
  clip: Pick<RecordedClip, 'blob' | 'durationMs'>,
  fields: Record<string, string> = {},
  headers?: HeadersInit,
): Promise<T> {
  const body = new FormData();
  const extension = clip.blob.type.includes('mp4')
    ? 'm4a'
    : clip.blob.type.includes('ogg')
      ? 'ogg'
      : 'webm';
  body.append('audio', clip.blob, `recitation.${extension}`);
  body.append('durationMs', String(clip.durationMs));
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  const response = await fetch(endpoint, { method: 'POST', body, headers });
  return (await response.json()) as T;
}

/** MediaRecorder and a microphone are available. */
export function recordingSupported() {
  return supported();
}

function supported() {
  return (
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

/**
 * Record one verse (up to maxSeconds), listen back, re-record or
 * send. Nothing leaves the browser until the player presses send.
 */
export function Recorder<T extends UploadAnswer>({
  endpoint,
  fields = {},
  maxSeconds,
  maxBytes,
  sendLabel = 'أرسل البيت',
  onResult,
  beforeStart,
  onActiveChange,
  onClip,
}: RecorderProps<T>) {
  const [status, setStatus] = useState<Status>('idle');
  const wasRecording = useRef(false);
  const activeChange = useRef(onActiveChange);
  const clipReady = useRef(onClip);
  useEffect(() => {
    activeChange.current = onActiveChange;
    clipReady.current = onClip;
  });
  useEffect(() => {
    const recording = status === 'recording';
    if (recording !== wasRecording.current) {
      wasRecording.current = recording;
      activeChange.current?.(recording, status === 'recorded');
    }
  }, [status]);
  const [problem, setProblem] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string; durationMs: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const startedAt = useRef(0);

  function release() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }

  // Stop the microphone when leaving.
  useEffect(
    () => () => {
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );
  // Free each preview once it is replaced or discarded.
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );

  // Recording timer, with an automatic stop at the limit.
  useEffect(() => {
    if (status !== 'recording') return;
    const timer = setInterval(() => {
      const seconds = (Date.now() - startedAt.current) / 1000;
      setElapsed(seconds);
      if (seconds >= maxSeconds) recorder.current?.stop();
    }, 200);
    return () => clearInterval(timer);
  }, [status, maxSeconds]);

  async function start() {
    setProblem(null);
    if (!supported()) {
      setProblem('متصفحك لا يدعم التسجيل. اكتب البيت بدلًا من ذلك.');
      return;
    }
    setStatus('starting');
    try {
      await beforeStart?.();
    } catch {
      // Waiting is best effort.
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (error) {
      setStatus('idle');
      const name = (error as DOMException)?.name;
      setProblem(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'لم يُسمح باستعمال الميكروفون. اسمح به من إعدادات المتصفح، أو اكتب البيت بدلًا من ذلك.'
          : 'لم نجد ميكروفونًا يعمل. اكتب البيت بدلًا من ذلك.',
      );
      return;
    }
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const media = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    media.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    media.addEventListener('stop', () => {
      release();
      const blob = new Blob(chunks, { type: media.mimeType || mimeType || 'audio/webm' });
      const durationMs = Date.now() - startedAt.current;
      if (blob.size === 0) {
        setStatus('idle');
        setProblem('لم يُسجَّل شيء. حاول مرة أخرى.');
        return;
      }
      if (blob.size > maxBytes) {
        setStatus('idle');
        setProblem('التسجيل أكبر من المسموح. سجّل بيتًا واحدًا.');
        return;
      }
      setClip({ blob, url: URL.createObjectURL(blob), durationMs });
      setStatus('recorded');
      clipReady.current?.(blob);
    });
    recorder.current = media;
    startedAt.current = Date.now();
    setElapsed(0);
    media.start();
    setStatus('recording');
  }

  function stop() {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }

  function discard() {
    setClip(null);
    setStatus('idle');
  }

  async function send() {
    if (!clip) return;
    setStatus('sending');
    setProblem(null);
    try {
      const result = await uploadRecording<T>(endpoint, clip, fields);
      if (!result.ok) {
        setStatus('recorded');
        setProblem(result.message ?? 'تعذّر الإرسال.');
      } else {
        setClip(null);
        setStatus('idle');
      }
      onResult(result);
    } catch {
      setStatus('recorded');
      setProblem('تعذّر الإرسال. تحقق من الاتصال وأعد المحاولة.');
    }
  }

  return (
    <div className="space-y-3">
      {status === 'recording' ? (
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={stop} className="min-w-32">
            <span aria-hidden="true" className="size-3 animate-pulse rounded-full bg-on-action" />
            أوقف التسجيل
          </Button>
          <span className="tabular-nums text-ink-soft" aria-live="off">
            {formatInteger(Math.floor(elapsed))} / {formatInteger(maxSeconds)} ث
          </span>
          <span role="status" className="sr-only">
            يجري التسجيل
          </span>
        </div>
      ) : status === 'recorded' || status === 'sending' ? (
        <div className="space-y-3">
          {clip ? <AudioPlayer src={clip.url} label="استمع إلى تسجيلك" preload="metadata" /> : null}
          <div className="flex flex-wrap gap-3">
            <Button onClick={send} disabled={status === 'sending'}>
              {status === 'sending' ? 'نرسل ونتعرّف…' : sendLabel}
            </Button>
            <Button variant="secondary" onClick={discard} disabled={status === 'sending'}>
              أعد التسجيل
            </Button>
          </div>
        </div>
      ) : (
        <Button onClick={start} disabled={status === 'starting'} className="min-w-40">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5">
            <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
            <path
              d="M6 11a6 6 0 0 0 12 0M12 17v4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          {status === 'starting' ? 'نفتح الميكروفون…' : 'سجّل بيتك'}
        </Button>
      )}
      {problem ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
