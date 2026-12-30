import 'server-only';
import { serverEnv } from './env';
import { secretsMatch } from './secret-compare';

const MIN_SECRET_LENGTH = 32;
const headers = { 'Cache-Control': 'no-store' };
let warned = false;

/**
 * Check a scheduled job's `Authorization: Bearer <CRON_SECRET>`. Returns the refusal to send, or
 * null when the caller may go on. Without a configured secret the endpoint does not exist (404).
 */
export function refuseCron(request: Request): Response | null {
  const secret = serverEnv().CRON_SECRET;
  if (!secret) return Response.json({ error: 'not_found' }, { status: 404, headers });
  if (secret.length < MIN_SECRET_LENGTH && !warned) {
    warned = true;
    console.warn(
      `CRON_SECRET is shorter than ${MIN_SECRET_LENGTH} characters. Use: openssl rand -base64 32`,
    );
  }
  return secretsMatch(request.headers.get('authorization') ?? '', `Bearer ${secret}`)
    ? null
    : Response.json({ error: 'unauthorized' }, { status: 401, headers });
}
