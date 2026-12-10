import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonicalMailbox, UNUSED_EMAIL_OTP_PATHS, USED_EMAIL_OTP_PATHS } from './auth-email-limit';

describe('canonicalMailbox', () => {
  it('lower-cases and trims', () => {
    expect(canonicalMailbox('  Reader@Example.COM ')).toBe('reader@example.com');
  });

  it('drops the +tag, and the dots, for Gmail, and folds googlemail.com', () => {
    expect(canonicalMailbox('v.i.c.t.i.m+x@gmail.com')).toBe('victim@gmail.com');
    expect(canonicalMailbox('Victim+1@GMAIL.com')).toBe('victim@gmail.com');
    expect(canonicalMailbox('victim@googlemail.com')).toBe('victim@gmail.com');
  });

  it.each(['outlook.com', 'hotmail.com', 'icloud.com', 'proton.me', 'fastmail.com'])(
    'drops the +tag but keeps the dots at %s',
    (host) => {
      expect(canonicalMailbox(`first.last+news@${host}`)).toBe(`first.last@${host}`);
    },
  );

  it('folds provider domains that share mailboxes', () => {
    expect(canonicalMailbox('a+x@pm.me')).toBe('a@proton.me');
    expect(canonicalMailbox('a+x@protonmail.com')).toBe('a@proton.me');
  });

  it('does not assume other domains ignore +tags or dots: a+b and a are different mailboxes', () => {
    expect(canonicalMailbox('a+b@example.com')).toBe('a+b@example.com');
    expect(canonicalMailbox('first.last@example.com')).toBe('first.last@example.com');
    // Yahoo uses a hyphen for tags and treats + as an ordinary character.
    expect(canonicalMailbox('a+b@yahoo.com')).toBe('a+b@yahoo.com');
    // A look-alike host must not be treated as Gmail.
    expect(canonicalMailbox('a.b+c@gmail.com.example.org')).toBe('a.b+c@gmail.com.example.org');
    expect(canonicalMailbox('a.b+c@notgmail.com')).toBe('a.b+c@notgmail.com');
  });

  it('leaves a leading plus, quoted local parts and malformed values alone', () => {
    expect(canonicalMailbox('+tag@gmail.com')).toBe('+tag@gmail.com');
    expect(canonicalMailbox('"a.b+c"@gmail.com')).toBe('"a.b+c"@gmail.com');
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
