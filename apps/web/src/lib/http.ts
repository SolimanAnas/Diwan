import 'server-only';
import { serverEnv } from './env';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/**
 * Defence in depth for state-changing route handlers (server actions check
 * this themselves): the request must come from our own pages.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin) return origin === new URL(serverEnv().APP_URL).origin;
  return request.headers.get('sec-fetch-site') === 'same-origin';
}
