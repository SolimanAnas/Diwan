import { describe, expect, it } from 'vitest';
import { newPollSchema } from './poll-rules';

const base = { question: 'ما أفخر بيت؟', options: ['أ', 'ب'], duration: '3d' };

describe('poll input', () => {
  it('accepts a question with two to six distinct options', () => {
    expect(newPollSchema.safeParse(base).success).toBe(true);
    expect(
      newPollSchema.safeParse({ ...base, options: ['١', '٢', '٣', '٤', '٥', '٦'] }).success,
    ).toBe(true);
  });

  it('collapses whitespace and rejects the rest', () => {
    expect(newPollSchema.parse({ ...base, question: '  ما   أفخر \n بيت؟ ' }).question).toBe(
      'ما أفخر بيت؟',
    );
    for (const bad of [
      { ...base, question: '   ' },
      { ...base, options: ['وحيد'] },
      { ...base, options: ['أ', 'أ'] },
      { ...base, options: ['١', '٢', '٣', '٤', '٥', '٦', '٧'] },
      { ...base, options: ['أ', 'ب'.repeat(201)] },
      { ...base, duration: '30d' },
    ]) {
      expect(newPollSchema.safeParse(bad).success).toBe(false);
    }
  });
});
