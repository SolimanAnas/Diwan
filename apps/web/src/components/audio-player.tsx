'use client';

import { useRef, useState } from 'react';
import { formatInteger } from '@/lib/format';

/** The clip playing now: starting another one stops it, so recitations never overlap. */
let activeClip: HTMLAudioElement | null = null;

function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${formatInteger(minutes)}:${rest < 10 ? formatInteger(0) : ''}${formatInteger(rest)}`;
}

/** Fixed bar heights (percent), so server and browser draw the same waveform. */
const BARS = Array.from({ length: 56 }, (_, i) =>
  Math.round(18 + 82 * Math.abs(Math.sin(i * 0.83) * Math.cos(i * 0.31 + 0.6)) ** 0.8),
);

/**
 * A compact player for recitations, in the app's own type and colours (the
 * browser's control differs on every platform). The <audio> element stays in
 * the page, unrendered, and does the playing. If the file cannot be played
 * (deleted, made private, missing from storage), it says so instead of
 * showing a dead control.
 */
export function AudioPlayer({
  src,
  label,
  preload = 'none',
  unavailableText = 'التسجيل غير متاح.',
}: {
  src: string;
  /** Names the recording for screen readers, e.g. «إلقاء سلمى». */
  label: string;
  preload?: 'none' | 'metadata';
  unavailableText?: string;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);

  if (failed) return <p className="text-sm text-ink-soft">{unavailableText}</p>;

  function readDuration(element: HTMLAudioElement) {
    if (Number.isFinite(element.duration) && element.duration > 0) {
      setDuration(element.duration);
    } else if (element.duration === Infinity) {
      // Browser recordings (WebM) often carry no duration until read to the end.
      element.currentTime = Number.MAX_SAFE_INTEGER;
    }
  }

  async function toggle() {
    const element = audio.current;
    if (!element) return;
    if (element.paused) {
      try {
        await element.play();
      } catch {
        setFailed(true);
      }
    } else {
      element.pause();
    }
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-h-14 w-full items-center gap-2.5 rounded-full border border-line bg-surface/90 ps-1.5 pe-3.5 shadow-[0_1px_0_rgb(255_255_255/0.6)_inset,0_6px_16px_-12px_rgb(60_40_10/0.35)]"
    >
      <audio
        src={src}
        preload={preload}
        ref={(element) => {
          audio.current = element;
          // It may have failed before React hydrated and attached onError.
          if (element?.error) setFailed(true);
        }}
        onError={() => setFailed(true)}
        onLoadedMetadata={(event) => readDuration(event.currentTarget)}
        onDurationChange={(event) => {
          const element = event.currentTarget;
          if (Number.isFinite(element.duration) && element.duration > 0) {
            setDuration(element.duration);
            if (element.currentTime > element.duration) element.currentTime = 0;
          }
        }}
        onTimeUpdate={(event) => {
          const element = event.currentTarget;
          if (Number.isFinite(element.duration)) setCurrent(element.currentTime);
        }}
        onPlay={(event) => {
          const element = event.currentTarget;
          if (activeClip && activeClip !== element) activeClip.pause();
          activeClip = element;
          setPlaying(true);
        }}
        onPause={(event) => {
          if (activeClip === event.currentTarget) activeClip = null;
          setPlaying(false);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrent(0);
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'إيقاف مؤقت' : 'تشغيل'}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-action text-on-action shadow-[0_3px_8px_-3px_rgb(0_0_0/0.5)] transition-transform hover:bg-action/90 active:scale-95"
      >
        {playing ? (
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 fill-current">
            <rect x="3" y="2" width="3.5" height="12" rx="1" />
            <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
          </svg>
        ) : (
          // Play points the way the text runs: right to left.
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 fill-current">
            <path d="M4 2.5v11a.8.8 0 0 0 1.2.7l9-5.5a.8.8 0 0 0 0-1.4l-9-5.5A.8.8 0 0 0 4 2.5z" />
          </svg>
        )}
      </button>
      <span
        dir="ltr"
        className="w-9 shrink-0 text-xs text-ink-soft tabular-nums"
        aria-hidden="true"
      >
        {clock(current)}
      </span>
      <div className="relative h-8 min-w-0 flex-1">
        <div aria-hidden="true" className="flex h-full items-center gap-[2px]">
          {BARS.map((height, index) => (
            <span
              key={index}
              style={{ height: `${height}%` }}
              className={`min-w-px flex-1 rounded-full ${
                duration && index / BARS.length < current / duration ? 'bg-gilt' : 'bg-ink-soft/35'
              }`}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(current, duration || 0)}
          disabled={!duration}
          aria-label="موضع التشغيل"
          aria-valuetext={clock(current)}
          onChange={(event) => {
            const element = audio.current;
            const value = Number(event.target.value);
            if (element) element.currentTime = value;
            setCurrent(value);
          }}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>
      <span
        dir="ltr"
        className="w-9 shrink-0 text-end text-xs text-ink-soft tabular-nums"
        aria-hidden="true"
      >
        {clock(duration)}
      </span>
      <button
        type="button"
        onClick={() => {
          const element = audio.current;
          if (!element) return;
          element.muted = !element.muted;
          setMuted(element.muted);
        }}
        aria-label={muted ? 'ألغِ كتم الصوت' : 'اكتم الصوت'}
        aria-pressed={muted}
        className="grid size-8 shrink-0 place-items-center rounded-full text-ink-soft hover:text-ink"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 10v4h3.5l4.5 3.5v-11L7.5 10z" fill="currentColor" />
          {muted ? (
            <path d="M16 9.5l4 5M20 9.5l-4 5" />
          ) : (
            <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
          )}
        </svg>
      </button>
    </div>
  );
}
