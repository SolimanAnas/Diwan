import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';

/**
 * The visitor's IP address, but only where the platform guarantees it.
 *
 * `X-Forwarded-For` is just a request header: anywhere the app is reached directly, a caller
 * sets it to whatever they like and would dodge (or pin on someone else) any per-IP limit.
 * On Vercel the edge overwrites `x-vercel-forwarded-for` (and `x-real-ip`) with the address it
 * saw, so those cannot be forged by the caller. Vercel sets `VERCEL=1` in its runtime. Anywhere
 * else (local dev, CI, a self-hosted build) this returns null and callers must not rely on it.
 */
export function trustedClientIp(
  headers: Pick<Headers, 'get'>,
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (env.VERCEL !== '1') return null;
  const raw = headers.get('x-vercel-forwarded-for') ?? headers.get('x-real-ip');
  const first = raw?.split(',')[0]?.trim();
  return first && isIP(first) ? first : null;
}

/**
 * A rate-limit key that does not store the value it counts (an address, an email): a keyed hash,
 * so the table holds nothing that identifies a visitor, and only this deployment can recompute it.
 */
export function hashedLimitKey(scope: string, value: string, secret: string): string {
  const digest = createHmac('sha256', secret).update(value).digest('hex').slice(0, 32);
  return `${scope}:${digest}`;
}

/**
 * The part of an address that stands for one visitor. A single IPv6 connection is handed a whole
 * /64, so counting full addresses would give it endless allowances.
 */
export function visitorNetwork(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  // The URL parser writes every IPv6 form the same way: lower case, zeros shortened.
  const canonical = new URL(`http://[${ip.split('%')[0]}]`).hostname.slice(1, -1);
  const [head = '', tail] = canonical.split('::');
  const left = head.split(':').filter(Boolean);
  const right = (tail ?? '').split(':').filter(Boolean);
  const zeros = Array<string>(tail === undefined ? 0 : 8 - left.length - right.length).fill('0');
  const groups = [...left, ...zeros, ...right];
  // An IPv4 address written as IPv6 (::ffff:a.b.c.d) shares its first half with all the others.
  if (groups.slice(0, 5).every((group) => group === '0') && groups[5] === 'ffff') return canonical;
  return `${groups.slice(0, 4).join(':')}::/64`;
}

/** A rate-limit key for a visitor's address. */
export function ipLimitKey(scope: string, ip: string, secret: string): string {
  return hashedLimitKey(scope, visitorNetwork(ip), secret);
}
