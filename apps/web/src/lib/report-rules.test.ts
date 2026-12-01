import { describe, expect, it } from 'vitest';
import { corpusReportSchema } from './report-rules';

const base = {
  targetType: 'verse',
  targetId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  reason: 'wrong_text',
  details: '',
  suggestedCorrection: '',
  referenceUrl: '',
};

describe('corpusReportSchema', () => {
  it('accepts a minimal report and turns empty fields into null', () => {
    expect(corpusReportSchema.parse(base)).toEqual({
      ...base,
      details: null,
      suggestedCorrection: null,
      referenceUrl: null,
    });
  });

  it('requires details when the reason is "other"', () => {
    const result = corpusReportSchema.safeParse({ ...base, reason: 'other' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['details']);
  });

  it('accepts only https reference links', () => {
    expect(
      corpusReportSchema.safeParse({ ...base, referenceUrl: 'http://example.org' }).success,
    ).toBe(false);
    expect(
      corpusReportSchema.safeParse({ ...base, referenceUrl: 'javascript:alert(1)' }).success,
    ).toBe(false);
    expect(
      corpusReportSchema.parse({ ...base, referenceUrl: 'https://example.org/x' }).referenceUrl,
    ).toBe('https://example.org/x');
  });

  it('rejects reasons that are not for corpus content and malformed ids', () => {
    expect(corpusReportSchema.safeParse({ ...base, reason: 'spam' }).success).toBe(false);
    expect(corpusReportSchema.safeParse({ ...base, targetId: '1 OR 1=1' }).success).toBe(false);
    expect(corpusReportSchema.safeParse({ ...base, targetType: 'profile' }).success).toBe(false);
  });

  it('limits lengths', () => {
    expect(corpusReportSchema.safeParse({ ...base, details: 'ت'.repeat(2001) }).success).toBe(
      false,
    );
    expect(
      corpusReportSchema.safeParse({ ...base, suggestedCorrection: 'ت'.repeat(1001) }).success,
    ).toBe(false);
  });
});
