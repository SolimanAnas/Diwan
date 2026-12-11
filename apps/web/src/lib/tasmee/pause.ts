/**
 * Where a reciter paused between the two halves of a verse (صدر and عجز).
 *
 * Reciters breathe between the hemistichs. We look for the longest quiet stretch in the
 * middle of the recording and use it to put the line break in the transcript, so the verse
 * arrives already split. No pause found means no break: the library match (or the player)
 * splits it instead.
 */

/** Analysis frame: 20 ms. */
const FRAME_SECONDS = 0.02;
/** Shortest quiet stretch that counts as the pause between hemistichs. */
const MIN_PAUSE_SECONDS = 0.25;
/** The pause must fall in this middle part of the spoken span (not a breath at either end). */
const MIDDLE = [0.2, 0.8] as const;

export interface Pause {
  /** Position as a fraction (0–1) of the spoken part of the recording. */
  fraction: number;
  /** The sample at the middle of the pause. */
  sample: number;
}

/** The pause between the hemistichs, or null when there is no clear pause in the middle. */
export function findPause(samples: Float32Array, sampleRate: number): Pause | null {
  const size = Math.max(1, Math.round(sampleRate * FRAME_SECONDS));
  const frames = Math.floor(samples.length / size);
  if (frames < 10) return null;
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f += 1) {
    let sum = 0;
    for (let i = f * size; i < (f + 1) * size; i += 1) sum += samples[i]! * samples[i]!;
    energy[f] = Math.sqrt(sum / size);
  }
  const sorted = Float32Array.from(energy).sort();
  const floor = sorted[Math.floor(frames * 0.1)]!;
  const loud = sorted[Math.floor(frames * 0.9)]!;
  if (loud <= floor * 2 || loud < 1e-4) return null;
  const threshold = floor + (loud - floor) * 0.2;
  const voiced = (f: number) => energy[f]! > threshold;

  let first = 0;
  while (first < frames && !voiced(first)) first += 1;
  let last = frames - 1;
  while (last > first && !voiced(last)) last -= 1;
  const span = last - first;
  if (span < 10) return null;

  const minRun = Math.ceil(MIN_PAUSE_SECONDS / FRAME_SECONDS);
  let best: { start: number; length: number } | null = null;
  let start = -1;
  for (let f = first; f <= last + 1; f += 1) {
    if (f <= last && !voiced(f)) {
      if (start < 0) start = f;
      continue;
    }
    if (start >= 0) {
      const length = f - start;
      const middle = (start + length / 2 - first) / span;
      if (
        length >= minRun &&
        middle >= MIDDLE[0] &&
        middle <= MIDDLE[1] &&
        (!best || length > best.length)
      ) {
        best = { start, length };
      }
      start = -1;
    }
  }
  if (!best) return null;
  const centre = best.start + best.length / 2;
  return { fraction: (centre - first) / span, sample: Math.round(centre * size) };
}

const words = (text: string) => text.split(/\s+/u).filter(Boolean);

/**
 * Join recognised phrases into one transcript, with a line break where the reciter paused.
 *
 * `phrases` are the recogniser's own segments (it often starts a new one after a pause);
 * `pause` is `findPause`'s fraction. The break goes at the phrase boundary nearest the
 * pause, or, within a single phrase, at the word nearest it. With no pause, the break goes at
 * the phrase boundary nearest the middle, if the recogniser split the text at all.
 */
export function withHemistichBreak(phrases: readonly string[], pause: number | null): string {
  const parts = phrases.map((phrase) => words(phrase)).filter((part) => part.length > 0);
  const all = parts.flat();
  if (all.length < 2) return all.join(' ');
  const target = pause ?? 0.5;

  let at: number | null = null;
  if (parts.length > 1) {
    let count = 0;
    let bestDistance = Infinity;
    for (const part of parts.slice(0, -1)) {
      count += part.length;
      const distance = Math.abs(count / all.length - target);
      if (distance < bestDistance) {
        bestDistance = distance;
        at = count;
      }
    }
  } else if (pause !== null) {
    at = Math.min(all.length - 1, Math.max(1, Math.round(all.length * pause)));
  }
  if (at === null) return all.join(' ');
  return `${all.slice(0, at).join(' ')}\n${all.slice(at).join(' ')}`;
}
