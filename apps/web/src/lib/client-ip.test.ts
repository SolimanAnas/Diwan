import { describe, expect, it } from 'vitest';
import { ipLimitKey, trustedClientIp, visitorNetwork } from './client-ip';

const headers = (values: Record<string, string>) => new Headers(values);
const onVercel = { VERCEL: '1' };

describe('trustedClientIp', () => {
  it('trusts the Vercel-set header on Vercel', () => {
    expect(trustedClientIp(headers({ 'x-vercel-forwarded-for': '203.0.113.9' }), onVercel)).toBe(
      '203.0.113.9',
    );
  });

  it('takes the first address of a list and supports IPv6', () => {
    expect(
      trustedClientIp(headers({ 'x-vercel-forwarded-for': '203.0.113.9, 10.0.0.1' }), onVercel),
    ).toBe('203.0.113.9');
    expect(trustedClientIp(headers({ 'x-real-ip': '2001:db8::1' }), onVercel)).toBe('2001:db8::1');
  });

  it('is null anywhere but Vercel, however the headers are set: callers can forge them', () => {
    const forged = headers({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '1.2.3.4' });
    expect(trustedClientIp(forged, {})).toBeNull();
    expect(trustedClientIp(forged, { VERCEL: '0' })).toBeNull();
    expect(trustedClientIp(headers({ 'x-vercel-forwarded-for': '1.2.3.4' }), {})).toBeNull();
  });

  it('ignores X-Forwarded-For even on Vercel, and values that are not addresses', () => {
    expect(trustedClientIp(headers({ 'x-forwarded-for': '1.2.3.4' }), onVercel)).toBeNull();
    expect(
      trustedClientIp(headers({ 'x-vercel-forwarded-for': 'not-an-ip' }), onVercel),
    ).toBeNull();
    expect(trustedClientIp(headers({}), onVercel)).toBeNull();
  });
});

describe('ipLimitKey', () => {
  it('is stable, scoped, secret-dependent and does not contain the address', () => {
    const key = ipLimitKey('takedown-ip', '203.0.113.9', 'secret-a');
    expect(key).toBe(ipLimitKey('takedown-ip', '203.0.113.9', 'secret-a'));
    expect(key).not.toContain('203.0.113.9');
    expect(key.startsWith('takedown-ip:')).toBe(true);
    expect(key).not.toBe(ipLimitKey('takedown-ip', '203.0.113.9', 'secret-b'));
    expect(key).not.toBe(ipLimitKey('takedown-ip', '203.0.113.10', 'secret-a'));
  });
});

describe('visitorNetwork', () => {
  it('counts one IPv6 /64 as one visitor, however the address is written', () => {
    const network = visitorNetwork('2001:db8:1:2:aaaa::1');
    expect(network).toBe('2001:db8:1:2::/64');
    expect(visitorNetwork('2001:0DB8:0001:0002:ffff:1:2:3')).toBe(network);
    expect(visitorNetwork('2001:db8:1:3::1')).not.toBe(network);
    expect(visitorNetwork('2001:db8::1')).toBe('2001:db8:0:0::/64');
  });

  it('keeps IPv4 visitors apart, also when written as IPv6', () => {
    expect(visitorNetwork('203.0.113.9')).toBe('203.0.113.9');
    expect(visitorNetwork('::ffff:203.0.113.9')).not.toBe(visitorNetwork('::ffff:203.0.113.10'));
  });
});
