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
 * A rate-limit key for an address that does not store the address itself: a keyed hash, so the
 * table holds nothing that identifies a visitor, and only this deployment can recompute it.
 */
export function ipLimitKey(scope: string, ip: string, secret: string): string {
  const digest = createHmac('sha256', secret).update(ip).digest('hex').slice(0, 32);
  return `${scope}:${digest}`;
}
