import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonicalMailbox, UNUSED_EMAIL_OTP_PATHS, USED_EMAIL_OTP_PATHS } from './auth-email-limit';

describe('canonicalMailbox', () => {
  it('lower-cases and trims', () => {
    expect(canonicalMailbox('  Reader@Example.COM ')).toBe('reader@example.com');
  });

  it('drops the +tag so aliases share one counter', () => {
    expect(canonicalMailbox('victim+1@example.com')).toBe('victim@example.com');
    expect(canonicalMailbox('victim+anything.else@example.com')).toBe('victim@example.com');
  });

  it('drops dots and the +tag for Gmail, and folds googlemail.com', () => {
    expect(canonicalMailbox('v.i.c.t.i.m+x@gmail.com')).toBe('victim@gmail.com');
    expect(canonicalMailbox('victim@googlemail.com')).toBe('victim@gmail.com');
  });

  it('keeps dots for other providers, where they are significant', () => {
    expect(canonicalMailbox('first.last@example.com')).toBe('first.last@example.com');
  });

  it('leaves a leading plus and malformed values alone', () => {
    expect(canonicalMailbox('+tag@example.com')).toBe('+tag@example.com');
    expect(canonicalMailbox('not-an-email')).toBe('not-an-email');
  });
});

describe('email-code endpoints', () => {
  it('accounts for every endpoint the installed Better Auth email-OTP plugin registers', () => {
    // A library upgrade that adds an endpoint which sends or checks codes must be a decision:
    // either the app uses it (and the per-email limit covers it) or it is switched off.
    const require = createRequire(import.meta.url);
    const plugins = require.resolve('better-auth/plugins');
    const routes = readFileSync(join(dirname(plugins), 'email-otp', 'routes.mjs'), 'utf8');
    const registered = [...routes.matchAll(/createAuthEndpoint\("([^"]+)"/g)].map((m) => m[1]);
    expect(registered.length).toBeGreaterThan(0);
    const known = new Set([...USED_EMAIL_OTP_PATHS, ...UNUSED_EMAIL_OTP_PATHS]);
    expect(registered.filter((path) => !known.has(path ?? ''))).toEqual([]);
  });

  it('never lists a path as both used and disabled', () => {
    expect(UNUSED_EMAIL_OTP_PATHS.filter((p) => USED_EMAIL_OTP_PATHS.includes(p))).toEqual([]);
  });
});
