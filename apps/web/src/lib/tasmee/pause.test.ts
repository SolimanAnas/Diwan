import { describe, expect, it } from 'vitest';
import { findPause, withHemistichBreak } from './pause';

const RATE = 16_000;

/** Tone for each `true` segment, near-silence for each `false`, each `seconds` long. */
function clip(segments: [boolean, number][]): Float32Array {
  const total = segments.reduce((sum, [, seconds]) => sum + seconds, 0);
  const out = new Float32Array(Math.round(total * RATE));
  let offset = 0;
  for (const [loud, seconds] of segments) {
    const length = Math.round(seconds * RATE);
    for (let i = 0; i < length; i += 1) {
      out[offset + i] = loud
        ? 0.5 * Math.sin((2 * Math.PI * 220 * i) / RATE)
        : 0.001 * Math.sin(i * 1.3);
    }
    offset += length;
  }
  return out;
}

describe('findPause', () => {
  it('finds the breath between two hemistichs', () => {
    const at = findPause(
      clip([
        [false, 0.4],
        [true, 2],
        [false, 0.6],
        [true, 2],
        [false, 0.4],
      ]),
      RATE,
    );
    expect(at).not.toBeNull();
    expect(at!.fraction).toBeGreaterThan(0.45);
    expect(at!.fraction).toBeLessThan(0.55);
    // The middle of the 0.6 s gap, which starts 2.4 s in.
    expect(Math.abs(at!.sample / RATE - 2.7)).toBeLessThan(0.05);
  });

  it('ignores a pause near either end', () => {
    expect(
      findPause(
        clip([
          [true, 0.3],
          [false, 0.6],
          [true, 4],
        ]),
        RATE,
      ),
    ).toBeNull();
  });

  it('ignores a short gap between words', () => {
    expect(
      findPause(
        clip([
          [true, 2],
          [false, 0.1],
          [true, 2],
        ]),
        RATE,
      ),
    ).toBeNull();
  });

  it('returns null for silence', () => {
    expect(findPause(clip([[false, 3]]), RATE)).toBeNull();
  });
});

describe('withHemistichBreak', () => {
  it('breaks at the phrase boundary nearest the pause', () => {
    expect(withHemistichBreak(['على قدر أهل العزم', 'تأتي العزائم', 'وتأتي على قدر'], 0.4)).toBe(
      'على قدر أهل العزم\nتأتي العزائم وتأتي على قدر',
    );
  });

  it('splits one phrase at the word nearest the pause', () => {
    expect(withHemistichBreak(['قفا نبك من ذكرى حبيب ومنزل'], 0.5)).toBe(
      'قفا نبك من\nذكرى حبيب ومنزل',
    );
  });

  it('uses the recogniser boundary when the audio shows no pause', () => {
    expect(withHemistichBreak(['قفا نبك', 'من ذكرى حبيب ومنزل'], null)).toBe(
      'قفا نبك\nمن ذكرى حبيب ومنزل',
    );
  });

  it('leaves one phrase without a pause whole', () => {
    expect(withHemistichBreak(['قفا نبك من ذكرى'], null)).toBe('قفا نبك من ذكرى');
  });
});
