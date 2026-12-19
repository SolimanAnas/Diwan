'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { recordingSupported, type RecordedClip } from '@/components/recorder';

/** Preferred containers, in order. Safari records MP4; Chrome and Firefox Opus. */
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];
/** How many level samples the live waveform keeps. */
const LEVELS = 36;
const LEVEL_EVERY_MS = 80;

export type VoiceStatus = 'idle' | 'starting' | 'recording' | 'paused';

interface Options {
  maxSeconds: number;
  maxBytes: number;
  /** Awaited before the microphone opens (e.g. let a cue finish so it is not recorded). */
  beforeStart?: () => Promise<void>;
  /** A recording finished and was kept (null: cancelled, empty or too large). */
  onDone: (clip: RecordedClip | null) => void;
  /** Recording started or resumed (`true`), or paused or ended (`false`). */
  onLiveChange?: (live: boolean) => void;
}

/**
 * The microphone for one clip: start, pause and resume, finish or cancel, with the time
 * spoken (pauses excluded) and live input levels for a waveform. Nothing is uploaded here.
 */
export function useVoiceRecorder({
  maxSeconds,
  maxBytes,
  beforeStart,
  onDone,
  onLiveChange,
}: Options) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  const opening = useRef(0);
  const media = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const keep = useRef(false);
  const spokenMs = useRef(0);
  const liveSince = useRef<number | null>(null);
  const done = useRef(onDone);
  const live = useRef(onLiveChange);
  useEffect(() => {
    done.current = onDone;
    live.current = onLiveChange;
  });

  const spoken = () =>
    spokenMs.current + (liveSince.current === null ? 0 : Date.now() - liveSince.current);

  const release = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    void audio.current?.close().catch(() => {});
    audio.current = null;
  }, []);

  useEffect(
    () => () => {
      opening.current += 1;
      keep.current = false;
      if (media.current && media.current.state !== 'inactive') media.current.stop();
      release();
    },
    [release],
  );

  // Timer, levels, and the automatic stop at the limit: only while the microphone is live.
  const analyser = useRef<AnalyserNode | null>(null);
  useEffect(() => {
    if (status !== 'recording') return;
    const samples = new Float32Array(1024);
    const timer = setInterval(() => {
      const seconds = spoken() / 1000;
      setElapsed(seconds);
      if (seconds >= maxSeconds) {
        keep.current = true;
        media.current?.stop();
        return;
      }
      const node = analyser.current;
      if (!node) return;
      node.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const value of samples) sum += value * value;
      const level = Math.min(1, Math.sqrt(sum / samples.length) * 5);
      setLevels((previous) => [...previous.slice(1 - LEVELS), level]);
    }, LEVEL_EVERY_MS);
    return () => clearInterval(timer);
  }, [status, maxSeconds]);

  /** Open the microphone and record; false when it could not start. */
  const start = useCallback(async (): Promise<boolean> => {
    if (media.current) return false;
    setProblem(null);
    if (!recordingSupported()) {
      setProblem('متصفحك لا يدعم التسجيل. اكتب البيت بدلًا من ذلك.');
      return false;
    }
    const request = ++opening.current;
    setStatus('starting');
    try {
      await beforeStart?.();
    } catch {
      // Waiting is best effort.
    }
    if (request !== opening.current) return false;
    try {
      const acquired = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      // A recording consent can be withdrawn while the browser is opening the mic.
      if (request !== opening.current) {
        acquired.getTracks().forEach((track) => track.stop());
        return false;
      }
      stream.current = acquired;
    } catch (error) {
      if (request !== opening.current) return false;
      setStatus('idle');
      const name = (error as DOMException)?.name;
      setProblem(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'لم يُسمح باستعمال الميكروفون. اسمح به من إعدادات المتصفح، أو اكتب البيت بدلًا من ذلك.'
          : 'لم نجد ميكروفونًا يعمل. اكتب البيت بدلًا من ذلك.',
      );
      return false;
    }
    try {
      audio.current = new AudioContext();
      const node = audio.current.createAnalyser();
      node.fftSize = 1024;
      audio.current.createMediaStreamSource(stream.current).connect(node);
      analyser.current = node;
    } catch {
      analyser.current = null; // No waveform; recording still works.
    }
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener('stop', () => {
      const durationMs = spoken();
      spokenMs.current = 0;
      liveSince.current = null;
      media.current = null;
      analyser.current = null;
      release();
      setStatus('idle');
      setElapsed(0);
      setLevels([]);
      live.current?.(false);
      if (!keep.current) return done.current(null);
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      if (blob.size === 0) {
        setProblem('لم يُسجَّل شيء. حاول مرة أخرى.');
        return done.current(null);
      }
      if (blob.size > maxBytes) {
        setProblem('التسجيل أكبر من المسموح. سجّل بيتًا واحدًا.');
        return done.current(null);
      }
      done.current({ blob, url: URL.createObjectURL(blob), durationMs });
    });
    media.current = recorder;
    keep.current = false;
    spokenMs.current = 0;
    liveSince.current = Date.now();
    setElapsed(0);
    setLevels([]);
    recorder.start();
    setStatus('recording');
    live.current?.(true);
    return true;
  }, [beforeStart, maxBytes, release]);

  /** Pausing needs MediaRecorder.pause (all current browsers). */
  const canPause =
    typeof window !== 'undefined' && 'pause' in (window.MediaRecorder?.prototype ?? {});

  const pause = useCallback(() => {
    const recorder = media.current;
    if (recorder?.state !== 'recording' || !canPause) return;
    recorder.pause();
    spokenMs.current = spoken();
    liveSince.current = null;
    setStatus('paused');
    live.current?.(false);
  }, [canPause]);

  const resume = useCallback(() => {
    const recorder = media.current;
    if (recorder?.state !== 'paused') return;
    recorder.resume();
    liveSince.current = Date.now();
    setStatus('recording');
    live.current?.(true);
  }, []);

  /** Stop and keep the clip (handed to `onDone`). */
  const finish = useCallback(() => {
    if (!media.current || media.current.state === 'inactive') return;
    keep.current = true;
    media.current.stop();
  }, []);

  /** Stop and throw the clip away. */
  const cancel = useCallback(() => {
    if (!media.current || media.current.state === 'inactive') return;
    keep.current = false;
    media.current.stop();
  }, []);

  return { status, elapsed, levels, problem, canPause, start, pause, resume, finish, cancel };
}
