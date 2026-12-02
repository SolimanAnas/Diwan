import { describe, expect, it } from 'vitest';
import { clampFontScale, MAX_FONT_SCALE, MIN_FONT_SCALE } from './reading-font';

describe('reading font scale', () => {
  it('clamps below min and above max and handles non-finite values', () => {
    expect(clampFontScale(0.2)).toBe(MIN_FONT_SCALE);
    expect(clampFontScale(2.5)).toBe(MAX_FONT_SCALE);
    expect(clampFontScale(Number.NaN)).toBe(1);
    expect(clampFontScale(1.1000000000000001)).toBe(1.1);
  });
});
