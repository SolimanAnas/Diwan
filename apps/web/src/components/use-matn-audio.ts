'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Matn } from '@/content/matun';

const RECITER_KEY = 'diwan_matn_reciter';
const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
export const REPEATS = [1, 2, 3, 0] as const; // 0 = until stopped

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
}

/**
 * Plays a matn's recording. With per-verse timings it follows one verse at a time (repeat,
 * previous, next, play-this-verse); otherwise it is a plain recording with seeking.
 */
export function useMatnAudio(matn: Matn) {
  const audio = matn.audio;
  const timed = Boolean(audio?.timed);
  const total = matn.verseCount;
  const element = useRef<HTMLAudioElement | null>(null);
  const [reciterId, setReciterId] = useState<string>(audio?.reciters[0]?.id ?? '');
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [current, setCurrent] = useState(-1); // zero-based verse index, timed only
  const [progress, setProgress] = useState(0); // 0..1 inside the verse (timed) or the recording
  const [repeat, setRepeat] = useState<(typeof REPEATS)[number]>(1);
  const [track, setTrack] = useState(-1); // index into reciter.tracks, chaptered recordings only
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const state = useRef({ current: -1, plays: 0, repeat: 1 as number, reciterId: '', track: -1 });
  const advance = useRef<() => void>(() => {});

  const reciter = useMemo(
    () => audio?.reciters.find((item) => item.id === reciterId) ?? audio?.reciters[0],
    [audio, reciterId],
  );

  useEffect(() => {
    state.current.repeat = repeat;
    state.current.reciterId = reciter?.id ?? '';
  }, [repeat, reciter]);

  // Restore the reader's chosen reciter once on the client.
  useEffect(() => {
    const saved = readStored(RECITER_KEY);
    if (saved && audio?.reciters.some((item) => item.id === saved)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore of a saved choice
      setReciterId(saved);
    }
  }, [audio]);

  const ensureElement = useCallback((): HTMLAudioElement => {
    if (!element.current) {
      const node = new Audio();
      node.preload = 'metadata';
      element.current = node;
    }
    return element.current;
  }, []);

  const mark = useCallback((index: number) => {
    state.current.current = index;
    setCurrent(index);
  }, []);

  // Keep following the playhead while sound is playing.
  useEffect(() => {
    const node = element.current;
    if (!node || !playing || !reciter) return;
    let frame = 0;
    const tick = () => {
      const time = node.currentTime;
      const spans = reciter.abyat;
      const at = state.current.current;
      if (timed && spans && at >= 0 && spans[at]) {
        const [start, end] = spans[at];
        setProgress(Math.min(1, Math.max(0, (time - start) / Math.max(0.1, end - start))));
        if (time >= end - 0.04) {
          const { plays, repeat: wanted } = state.current;
          if (wanted === 0 || plays + 1 < wanted) {
            state.current.plays = plays + 1;
            node.currentTime = start;
          } else if (at + 1 < spans.length) {
            state.current.plays = 0;
            mark(at + 1);
            const next = spans[at + 1]?.[0] ?? time;
            if (time < next) node.currentTime = next;
          } else {
            node.pause();
          }
        }
      } else if (node.duration) {
        setProgress(time / node.duration);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, reciter, timed, mark]);

  // Wire the element's events once, and release it on unmount.
  useEffect(() => {
    const node = ensureElement();
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      setLoading(false);
    };
    const onPlaying = () => {
      setLoading(false);
      setError(false);
    };
    const onWaiting = () => setLoading(true);
    const onError = () => {
      if (!node.getAttribute('src')) return;
      setError(true);
      setPlaying(false);
      setLoading(false);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
      advance.current();
    };
    node.addEventListener('play', onPlay);
    node.addEventListener('pause', onPause);
    node.addEventListener('playing', onPlaying);
    node.addEventListener('waiting', onWaiting);
    node.addEventListener('error', onError);
    node.addEventListener('ended', onEnded);
    return () => {
      node.pause();
      node.removeAttribute('src');
      node.load();
      node.removeEventListener('play', onPlay);
      node.removeEventListener('pause', onPause);
      node.removeEventListener('playing', onPlaying);
      node.removeEventListener('waiting', onWaiting);
      node.removeEventListener('error', onError);
      node.removeEventListener('ended', onEnded);
      element.current = null;
    };
  }, [ensureElement]);

  const load = useCallback(
    (at: number | null) => {
      const node = ensureElement();
      if (!reciter) return node;
      const url = reciter.tracks
        ? (reciter.tracks[Math.max(0, state.current.track)]?.url ?? '')
        : reciter.url;
      if (url && (!node.src || !node.src.endsWith(new URL(url, window.location.href).pathname))) {
        node.src = url;
      }
      node.playbackRate = speed;
      if (at !== null) {
        const seek = () => {
          try {
            node.currentTime = at;
          } catch {
            // Not seekable yet: loadedmetadata sets it.
          }
        };
        if (node.readyState >= 1) seek();
        else node.addEventListener('loadedmetadata', seek, { once: true });
      }
      return node;
    },
    [ensureElement, reciter, speed],
  );

  const start = useCallback((node: HTMLAudioElement) => {
    setError(false);
    if (node.paused || node.readyState < 3) setLoading(true);
    void node.play().catch((reason: unknown) => {
      if ((reason as { name?: string })?.name === 'AbortError') return;
      setError(true);
      setLoading(false);
    });
  }, []);

  /** Play verse `index` (timed recordings). */
  const playVerse = useCallback(
    (index: number) => {
      if (!timed || !reciter?.abyat?.[index]) return;
      const bounded = Math.min(Math.max(index, 0), reciter.abyat.length - 1);
      state.current.plays = 0;
      mark(bounded);
      setProgress(0);
      start(load(reciter.abyat[bounded]?.[0] ?? 0));
    },
    [timed, reciter, mark, start, load],
  );

  /** Play the recording of chapter `index` from its start (chaptered reciters). */
  const playTrack = useCallback(
    (index: number) => {
      if (!reciter?.tracks?.[index]) return;
      state.current.track = index;
      setTrack(index);
      setProgress(0);
      start(load(0));
    },
    [reciter, start, load],
  );

  useEffect(() => {
    advance.current = () => {
      const next = state.current.track + 1;
      if (reciter?.tracks && next < reciter.tracks.length) playTrack(next);
    };
  }, [reciter, playTrack]);

  const pause = useCallback(() => element.current?.pause(), []);

  const toggle = useCallback(() => {
    const node = element.current;
    if (playing && node) {
      node.pause();
      return;
    }
    if (reciter?.tracks) {
      if (state.current.track < 0) playTrack(0);
      else start(load(null));
      return;
    }
    if (timed) playVerse(state.current.current >= 0 ? state.current.current : 0);
    else start(load(null));
  }, [playing, timed, playVerse, start, load, reciter, playTrack]);

  const step = useCallback(
    (direction: 1 | -1) => {
      if (timed) {
        const base = state.current.current >= 0 ? state.current.current : 0;
        playVerse(Math.min(total - 1, Math.max(0, base + direction)));
      } else if (element.current) {
        element.current.currentTime = Math.max(0, element.current.currentTime + direction * 10);
      }
    },
    [timed, total, playVerse],
  );

  const seekTo = useCallback((fraction: number) => {
    const node = element.current;
    if (node?.duration) node.currentTime = fraction * node.duration;
    setProgress(fraction);
  }, []);

  const selectReciter = useCallback(
    (id: string) => {
      const was = playing;
      const verse = state.current.current;
      const time = element.current?.currentTime ?? 0;
      setReciterId(id);
      state.current.reciterId = id;
      writeStored(RECITER_KEY, id);
      const node = element.current;
      const next = audio?.reciters.find((item) => item.id === id);
      if (node && next) {
        node.pause();
        node.src = next.tracks
          ? (next.tracks[Math.max(0, state.current.track)]?.url ?? '')
          : next.url;
        node.playbackRate = speed;
        const resumeAt = timed && next.abyat && verse >= 0 ? next.abyat[verse]?.[0] : time;
        node.addEventListener(
          'loadedmetadata',
          () => {
            try {
              node.currentTime = resumeAt ?? 0;
            } catch {
              // Ignored: the recording starts from the beginning.
            }
            if (was) start(node);
          },
          { once: true },
        );
        setLoading(was);
      }
    },
    [audio, playing, speed, start, timed],
  );

  const cycleSpeed = useCallback(() => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;
    setSpeed(next);
    if (element.current) element.current.playbackRate = next;
  }, [speed]);

  const cycleRepeat = useCallback(() => {
    setRepeat((value) => REPEATS[(REPEATS.indexOf(value) + 1) % REPEATS.length] ?? 1);
    state.current.plays = 0;
  }, []);

  // Lock-screen controls.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({
      title: matn.title,
      artist: reciter?.name ?? '',
      album: 'المتون العلمية — ديوان',
    });
    session.setActionHandler('play', toggle);
    session.setActionHandler('pause', pause);
    session.setActionHandler('previoustrack', () => step(-1));
    session.setActionHandler('nexttrack', () => step(1));
    return () => {
      for (const action of ['play', 'pause', 'previoustrack', 'nexttrack'] as const) {
        session.setActionHandler(action, null);
      }
    };
  }, [matn.title, reciter, toggle, pause, step]);

  return {
    available: Boolean(audio && reciter),
    timed,
    reciters: audio?.reciters ?? [],
    reciter,
    track,
    playTrack,
    playing,
    loading,
    error,
    current,
    progress,
    repeat,
    speed,
    playVerse,
    toggle,
    pause,
    step,
    seekTo,
    selectReciter,
    cycleSpeed,
    cycleRepeat,
  };
}
