import { describe, expect, it } from 'vitest';
import { secretsMatch } from './secret-compare';

describe('secretsMatch', () => {
  it('accepts the same value', () => {
    expect(secretsMatch('Bearer s3cret', 'Bearer s3cret')).toBe(true);
  });

  it('refuses a different value, a prefix, an extension and an empty value', () => {
    expect(secretsMatch('Bearer s3cre', 'Bearer s3cret')).toBe(false);
    expect(secretsMatch('Bearer s3cret!', 'Bearer s3cret')).toBe(false);
    expect(secretsMatch('Bearer other', 'Bearer s3cret')).toBe(false);
    expect(secretsMatch('', 'Bearer s3cret')).toBe(false);
  });
});
