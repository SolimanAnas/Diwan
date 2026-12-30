import { DEFAULT_SQLITE_BASE_URL } from '@workspace/archive-client';
import { describe, expect, it } from 'vitest';
import { ENFORCED_POLICY, fullPolicy } from '../../content-security-policy';
import { TASMEE_MODEL_URLS } from './tasmee/config';

describe('content security policy', () => {
  it('allows the download addresses the app really uses', () => {
    const policy = fullPolicy({});
    expect(policy).toContain(new URL(DEFAULT_SQLITE_BASE_URL).origin);
    expect(policy).toContain(new URL(TASMEE_MODEL_URLS[0]!).origin);
    expect(fullPolicy({ NEXT_PUBLIC_SQLITE_BASE_URL: 'https://files.example.com/a/' })).toContain(
      'https://files.example.com ',
    );
  });

  it('never lets a configured value add a rule', () => {
    const policy = fullPolicy({ NEXT_PUBLIC_SQLITE_BASE_URL: "x; script-src *; 'unsafe-eval'" });
    expect(policy).not.toContain('script-src *');
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it('refuses plugins, foreign bases, foreign forms and framing', () => {
    expect(ENFORCED_POLICY).toBe(
      "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
  });
});
